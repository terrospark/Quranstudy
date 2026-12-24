import { AppState } from 'react-native';
import { create } from 'zustand';

import { pickDefaultLearner } from '../api/parse';
import { queryClient } from '../api/queryClient';
import type { AyahAudio, Chapter, Me, Reciter } from '../api/types';
import { haptics } from '../haptics';
import { useLearner } from '../state/learner';
import { usePlayback, type PlaybackPrefs } from '../state/playback';
import type { PlayBounds, PlayRange } from '../state/playRange';
import { isAnyReaderMounted, isReaderMounted, useReaderPosition } from '../state/readerPosition';
import { saveAhead } from './aheadFiles';
import { publishClock, resetClock } from './clock';
import { useDownloads } from './downloads/store';
import { createReciteEngine, STATUS_INTERVAL_MS, warmAudio, type AudioEngine, type EngineStatus } from './engine';
import { nextCursor, type Cursor } from './plan';
import { bismillahCached, bismillahFor } from './bismillah';
import { translationUrl } from './translation';
import { wordAt } from './wordTiming';
import { cacheAlQuranCloudAudio, cachedAlQuranCloudAudio } from './alQuranCloudCache';
import { useSleepTimer } from './sleepTimer';
import { useReaderSettings } from '../features/reader/readerSettings';
import { recitationQuery } from '../api/recitationQuery';
import { RECITERS_QUERY_KEY } from '../api/recitersKey';

export type { PlayBounds, PlayRange };

/** Names for the lock screen; a caller passes what it already has loaded. */
export interface NowPlayingMeta {
  surahName?: string | null;
  reciterName?: string | null;
}

interface PlayerState {
  chapter: number | null;
  verseKey: string | null;
  word: number | null;
  /**
   * 'translation' while the English reading of the ayah plays, after its recitation, and
   * 'bismillah' while the recited basmala plays before the first ayah of a surah.
   */
  phase: 'recitation' | 'translation' | 'bismillah';
  playing: boolean;
  loading: boolean;
  /** A tapped word is sounding over a recitation that resumes after it: not playing, but not a pause either. */
  interlude: boolean;
  /** Indexes into the chapter's ayahs that the recitation covers, inclusive. */
  range: { first: number; last: number } | null;
  /** The ayah playing and which repeat of it, and of the range, this is. */
  cursor: Cursor | null;
  /** False once the engine refused a speed change; the speed control hides then. */
  canSetRate: boolean;
  /**
   * `opts.range` defaults to 'from' with a fromKey, else 'surah'. `opts.prefs` overrides the
   * active learner's saved repeat and speed for this recitation. `opts.meta` names the surah
   * and reciter on the lock screen; without it a restart of the same chapter keeps the last names.
   */
  playChapter: (
    chapter: number,
    ayahs: AyahAudio[],
    fromKey?: string,
    opts?: { range?: PlayRange; bounds?: RangeExtra; prefs?: PlaybackPrefs; meta?: NowPlayingMeta },
  ) => Promise<void>;
  toggle: () => void;
  stop: () => void;
  /** Pauses the chapter (or cancels a pending ayah load) but keeps it, so toggle can resume it. */
  pause: () => void;
  /**
   * Re-scopes the recitation around the current ayah without playing, as `playChapter` would
   * for this range, with the repeats counted afresh. The engine is left alone, so toggle
   * resumes the same ayah where it paused (or, after the end, starts the new range).
   */
  setRange: (kind: PlayRange, bounds?: RangeExtra) => void;
  playWord: (url: string) => Promise<void>;
}

const IDLE = {
  chapter: null,
  verseKey: null,
  word: null,
  phase: 'recitation' as const,
  playing: false,
  loading: false,
  interlude: false,
  range: null,
  cursor: null,
};

let chapterEngine: AudioEngine | null = null;
let wordEngine: AudioEngine | null = null;
let unsubscribe: (() => void)[] = [];
let appStateSub: { remove: () => void } | null = null;

let ayahs: AyahAudio[] = [];
/** Currently loaded source; chapter recordings reuse one URL across all verse intervals. */
let activeSourceUrl: string | null = null;
/** The reciter's basmala file for the open chapter, or null (Al-Fatihah, At-Tawbah, none found). */
let bismillahUrl: string | null = null;
/** Set while the ayah that follows the basmala starts, so it does not start the basmala again. */
let bismillahDone = false;
let index = -1;
/** Bumped by every playChapter, stop and ayah load; a load that finds a newer token drops out. */
let token = 0;
/** False after an error or before the first load, so toggle reloads instead of resuming. */
let loaded = false;
/** Set while a word plays over a chapter that was playing. */
let resumeAfterWord = false;
/** Keeps `interlude` in the store in step, so the screen can tell a word's interruption from a pause. */
function setResumeAfterWord(next: boolean): void {
  resumeAfterWord = next;
  if (usePlayer.getState().interlude !== next) usePlayer.setState({ interlude: next });
}
/**
 * False from the moment an ayah is loaded until a status reports a position near the start.
 * Until then statuses may still belong to the previous source (stale position or finish).
 */
let synced = false;
let syncTargetMs = 0;
const SYNC_WINDOW_MS = 500;
/** If nothing synced this long after play(), the next status is trusted anyway. */
const SYNC_TIMEOUT_MS = 1000;
/** How long Play waits for a basmala that is not known yet before starting the surah without it. */
export const BISMILLAH_WAIT_MS = 300;
let syncTimer: ReturnType<typeof setTimeout> | null = null;
/** Latches after an error so repeated error ticks do not repeat fail(). Reset by startAyah and stop. */
let failed = false;
let wordFailed = false;
/** The prefs given to playChapter, if any; otherwise the active learner's saved prefs apply. */
let prefsOverride: PlaybackPrefs | null = null;
/** The lock-screen names for the chapter out now. */
let nowPlaying: { chapter: number; surahName: string | null; reciterName: string | null } | null = null;

/*
 * Following the engine's play state (lock screen, Control Centre, a phone call).
 * `commanded` is what the app last told the chapter engine (play or pause). Until a status
 * agrees with it (`confirmed`), statuses are part of that change: replace(), a seek or the
 * start of playback can report playing false for a moment. Only once the engine has agreed
 * does a different `playing` mean someone outside the app changed it. Busy statuses (loading,
 * buffering) never count, and statuses before `synced` belong to the previous source.
 * A pause from outside is applied after OUTSIDE_PAUSE_GRACE_MS: the engine reports playing
 * false as it reaches the end of an ayah, just before its didJustFinish, and that is no pause.
 */
let commanded = false;
let confirmed = true;
let outsidePauseTimer: ReturnType<typeof setTimeout> | null = null;
const OUTSIDE_PAUSE_GRACE_MS = 400;
/**
 * The engine's last report. iOS sometimes stops an ayah's file at its end without the
 * didJustFinish that should follow (a file whose header misstates its length, a stream whose last
 * bytes came late). A stop this close to a file's end is therefore taken as its finish, not a pause.
 */
let lastStatus: EngineStatus | null = null;
const END_SLACK_MS = 600;
/**
 * When the app last commanded the engine. A command is never confirmed if someone outside the
 * app changed it back meanwhile (a lock-screen pause while the next ayah buffers): once the
 * engine has disagreed for this long, the disagreement counts as an outside change.
 */
let commandedAt = 0;
const CONFIRM_DEADLINE_MS = 1500;
let confirmTimer: ReturnType<typeof setTimeout> | null = null;

/** The learner the app is acting for, outside React (as useActiveLearnerId resolves it). */
function activeLearnerId(): string | null {
  const me = queryClient.getQueryData<Me>(['me']);
  if (!me) return null;
  return pickDefaultLearner(me.learners, useLearner.getState().learnerId)?.id ?? null;
}

function currentPrefs(): PlaybackPrefs {
  return prefsOverride ?? usePlayback.getState().prefsFor(activeLearnerId());
}

/** Sets the chapter engine's speed; a refusal marks speed unsupported and is not retried. */
function applyRate(): void {
  if (!chapterEngine || !usePlayer.getState().canSetRate) return;
  try {
    chapterEngine.setRate(currentPrefs().rate);
  } catch {
    usePlayer.setState({ canSetRate: false });
  }
}

/**
 * Watches that an ayah the app started really plays. Some files (Quran.com's Shuraym, which lack a
 * length header) can leave iOS waiting with nothing further reported, which looked like a pause
 * after every ayah. Once the wait passes STALL_MS the engine is told to play again, and if that does
 * not help either, the file is loaded afresh.
 */
let stallTimer: ReturnType<typeof setTimeout> | null = null;
const STALL_MS = 2500;

function clearStallWatch(): void {
  if (stallTimer !== null) clearTimeout(stallTimer);
  stallTimer = null;
}

function stalled(): boolean {
  const s = lastStatus;
  if (!s) return true;
  return !s.playing && (s.busy || s.positionMs === 0);
}

function watchForStall(mine: number, i: number, kind: AyahKind, attempt: number): void {
  clearStallWatch();
  stallTimer = setTimeout(() => {
    stallTimer = null;
    if (mine !== token || !usePlayer.getState().playing || failed || !stalled()) return;
    if (attempt === 0) {
      enginePlay();
      watchForStall(mine, i, kind, 1);
    } else if (attempt === 1) {
      // A basmala at the top of a surah file is the file itself: reload it as the ayah, which plays it again.
      void startAyah(i, kind === 'bismillah' && !bismillahUrl ? 'recitation' : kind, true);
    }
  }, STALL_MS);
}

function clearSyncTimer(): void {
  if (syncTimer !== null) clearTimeout(syncTimer);
  syncTimer = null;
}

function clearOutsidePause(): void {
  if (outsidePauseTimer !== null) clearTimeout(outsidePauseTimer);
  outsidePauseTimer = null;
}

function clearConfirmTimer(): void {
  if (confirmTimer !== null) clearTimeout(confirmTimer);
  confirmTimer = null;
}

/** Plays the chapter engine, and records that the app asked for it. */
function enginePlay(): void {
  commanded = true;
  confirmed = false;
  commandedAt = Date.now();
  clearConfirmTimer();
  clearOutsidePause();
  chapterAudio().play();
}

/** Pauses the chapter engine, and records that the app asked for it. */
function enginePause(): void {
  commanded = false;
  confirmed = false;
  commandedAt = Date.now();
  clearConfirmTimer();
  clearOutsidePause();
  chapterEngine?.pause();
}

/** The bounds a page or custom range brings with it. */
export interface RangeExtra {
  pageRange?: PlayBounds;
  custom?: PlayBounds;
  /** For a juz or hizb range: the index of the last ayah of that juz or hizb within this surah. */
  stopAt?: number;
}

/**
 * The ayah indexes a range choice covers, starting from ayah index `start` of `count`. A page
 * or custom range uses the bounds it is given (clamped to the surah, swapped if reversed) and
 * falls back to "from" without them.
 */
export function rangeBounds(kind: PlayRange, start: number, count: number, extra?: RangeExtra): PlayBounds {
  const last = count - 1;
  if (kind === 'ayah') return { first: start, last: start };
  if (kind === 'surah') return { first: 0, last };
  // To the end of the juz or hizb: play starts where the listener is and stops at the boundary.
  if (kind === 'juz' || kind === 'hizb') {
    const stop = extra?.stopAt;
    return { first: start, last: stop === undefined ? last : Math.min(Math.max(stop, start), last) };
  }
  const given = kind === 'page' ? extra?.pageRange : kind === 'custom' ? extra?.custom : undefined;
  if (!given) return { first: start, last };
  const clamp = (n: number) => Math.min(Math.max(n, 0), last);
  const a = clamp(given.first);
  const b = clamp(given.last);
  return { first: Math.min(a, b), last: Math.max(a, b) };
}

/** Puts `<surah> · Ayah <n>` and the reciter on the lock screen for the current ayah. */
function showLockScreen(): void {
  const { chapter, verseKey, phase } = usePlayer.getState();
  if (chapter === null || verseKey === null || !chapterEngine) return;
  const names = nowPlaying?.chapter === chapter ? nowPlaying : null;
  chapterEngine.showOnLockScreen({
    title: `${names?.surahName || `Surah ${chapter}`} · Ayah ${verseKey.split(':')[1]}`,
    artist: phase === 'translation' ? 'English translation' : phase === 'bismillah' ? 'Bismillah' : names?.reciterName || 'Jariya',
  });
}

/** Injects engines (tests). `word` defaults to a second engine of the same kind. */
export function setEngine(chapter: AudioEngine, word?: AudioEngine): void {
  unsubscribe.forEach((u) => u());
  chapterEngine = chapter;
  wordEngine = word ?? null;
  unsubscribe = [chapter.onStatus(onChapterStatus)];
  if (word) unsubscribe.push(word.onStatus(onWordStatus));
  ayahs = [];
  activeSourceUrl = null;
  index = -1;
  loaded = false;
  synced = false;
  failed = false;
  wordFailed = false;
  clearSyncTimer();
  setResumeAfterWord(false);
  prefsOverride = null;
  nowPlaying = null;
  warmedStart = null;
  commanded = false;
  confirmed = true;
  clearConfirmTimer();
  clearOutsidePause();
  token += 1;
  reciterSwitch += 1;
  usePlayer.setState({ ...IDLE, canSetRate: true });
}

/** The ayahs of the chapter out now (empty after stop), to restart it with new options. Not reactive. */
export function chapterAyahs(): AyahAudio[] {
  return ayahs;
}

function chapterAudio(): AudioEngine {
  if (!chapterEngine) setEngine(createReciteEngine(), createReciteEngine());
  return chapterEngine as AudioEngine;
}

function wordAudio(): AudioEngine {
  chapterAudio();
  if (!wordEngine) {
    wordEngine = createReciteEngine();
    unsubscribe.push(wordEngine.onStatus(onWordStatus));
  }
  return wordEngine;
}

/** The reciter chosen in the settings, by name, when the catalog is in hand. */
function chosenReciterName(): string | null {
  const { reciterId, reciterKind, reciterSource } = useReaderSettings.getState();
  const catalog = queryClient.getQueryData<Reciter[]>([...RECITERS_QUERY_KEY]);
  return catalog?.find((r) => r.id === reciterId && r.kind === reciterKind && r.source === reciterSource)?.name ?? null;
}

let reciterSub: (() => void) | null = null;
/** Bumped by each reciter switch and each reset, so a switch whose list arrives late is dropped. */
let reciterSwitch = 0;

/**
 * A new reciter chosen while a surah is out: the screens show the new name at once, so the sound
 * follows. Playing, it carries on from the same ayah in the new voice, over the same range; paused,
 * it stays paused on the same ayah, and the next Play goes on from there in the new voice.
 */
function followReciterChoice(): void {
  if (reciterSub) return;
  reciterSub = useReaderSettings.subscribe((now, before) => {
    if (now.reciterId === before.reciterId && now.reciterKind === before.reciterKind && now.reciterSource === before.reciterSource) return;
    void switchReciter();
  });
}

async function switchReciter(): Promise<void> {
  const mine = ++reciterSwitch;
  const { chapter, verseKey, playing, loading, range } = usePlayer.getState();
  if (chapter === null || verseKey === null) return;
  const paused = !playing && !loading;
  const { reciterId, reciterKind, reciterSource } = useReaderSettings.getState();
  try {
    const list = await queryClient.fetchQuery<AyahAudio[]>(recitationQuery(reciterId, chapter, reciterKind, reciterSource));
    if (mine !== reciterSwitch || usePlayer.getState().chapter !== chapter) return;
    if (!list || list.length === 0) throw new Error('No recitation for this reciter');
    const at = usePlayer.getState().verseKey ?? verseKey;
    const still = usePlayer.getState();
    if (paused && !still.playing && !still.loading) {
      holdAt(chapter, list, at);
      return;
    }
    await usePlayer.getState().playChapter(chapter, list, at, {
      range: 'custom',
      bounds: range ? { custom: range } : undefined,
      prefs: prefsOverride ?? undefined,
      meta: { surahName: nowPlaying?.surahName ?? null, reciterName: chosenReciterName() },
    });
  } catch {
    // The old voice must not go on under the new name.
    if (mine === reciterSwitch && usePlayer.getState().chapter === chapter) {
      usePlayer.getState().stop();
      void haptics.warn();
    }
  }
}

/**
 * Puts the new reciter's list in place of the old, paused on ayah `at`: nothing sounds, and the next
 * Play (toggle) loads that ayah in the new voice. An ayah missing from the new list puts the player away.
 */
function holdAt(chapter: number, list: AyahAudio[], at: string): void {
  const i = list.findIndex((a) => a.verseKey === at);
  if (i < 0) {
    usePlayer.getState().stop();
    return;
  }
  token += 1;
  clearSyncTimer();
  resetClock();
  setResumeAfterWord(false);
  enginePause();
  loaded = false;
  activeSourceUrl = null;
  ayahs = list;
  index = i;
  warmedStart = null;
  // The old voice's basmala must not open the new one.
  bismillahUrl = bismillahCached(chapter) ?? null;
  if (bismillahUrl === null) void bismillahFor(chapter).then((url) => { if (ayahs === list) bismillahUrl = url; }).catch(() => undefined);
  if (nowPlaying) nowPlaying = { ...nowPlaying, reciterName: chosenReciterName() };
  const cursor = usePlayer.getState().cursor;
  usePlayer.setState({ verseKey: at, word: null, playing: false, loading: false, cursor: cursor ? { ...cursor, index: i } : cursor });
}

function ensureAppStateListener(): void {
  if (appStateSub) return;
  // The chapter keeps reciting in the background (lock screen controls take over). A word
  // clip stops; if it had paused a playing chapter, the chapter carries on.
  appStateSub = AppState.addEventListener('change', (state) => {
    if (state === 'background') {
      wordEngine?.pause();
      resumeChapterAfterWord();
    }
  });
}

function fail(): void {
  failed = true;
  resetClock();
  clearSyncTimer();
  token += 1;
  loaded = false;
  activeSourceUrl = null;
  setResumeAfterWord(false);
  enginePause();
  chapterEngine?.hideFromLockScreen();
  chapterEngine?.letGo?.();
  usePlayer.setState({ playing: false, loading: false, word: null });
  void haptics.warn();
}

type AyahKind = 'recitation' | 'translation' | 'bismillah';

/** Shorter than this, the start of a surah file before its first ayah is silence, not a basmala. */
const LEAD_IN_MIN_MS = 1500;

/**
 * Whether a surah file has the basmala recited before this first ayah. Al-Fatihah counts it as its
 * first ayah, and At-Tawbah has none (what opens its file is not a basmala).
 */
function hasLeadIn(ayah: AyahAudio): boolean {
  const chapter = Number(ayah.verseKey.split(':')[0]);
  return chapter !== 1 && chapter !== 9 && (ayah.startMs ?? 0) >= LEAD_IN_MIN_MS;
}

async function startAyah(i: number, kind: AyahKind = 'recitation', retry = false): Promise<void> {
  const mine = ++token;
  clearStallWatch();
  resetClock();
  const ayah = ayahs[i];
  // A surah (but Al-Fatihah and At-Tawbah) opens with the recited basmala, once per pass.
  const opensSurah =
    kind === 'recitation' && !bismillahDone && i === 0 && usePlayer.getState().cursor?.rangeRep === 1 && usePlayer.getState().cursor?.ayahRep === 1 && ayah.verseKey.endsWith(':1');
  // A whole-surah file (mp3quran) holds the reciter's own basmala before the first ayah: it plays from the top.
  const leadIn = opensSurah && hasLeadIn(ayah);
  if (opensSurah && (bismillahUrl || leadIn)) kind = 'bismillah';
  const sourceUrl =
    kind === 'translation'
      ? (translationUrl(ayah.verseKey) as string)
      : kind === 'bismillah' && !leadIn
        ? (bismillahUrl as string)
        : ayah.url;
  const startMs = kind === 'recitation' ? ayah.startMs ?? 0 : 0;
  bismillahDone = false;
  index = i;
  synced = false;
  lastStatus = null;
  syncTargetMs = startMs;
  failed = false;
  clearSyncTimer();
  usePlayer.setState({ verseKey: ayah.verseKey, word: null, phase: kind, loading: true });
  try {
    const reciterSource = useReaderSettings.getState().reciterSource;
    // A downloaded surah plays from the phone. An AlQuranCloud ayah plays from its cached copy when
    // that is there, else straight from the network. English translation audio is never downloaded.
    const downloaded = kind === 'translation' ? null : downloadedCopy(sourceUrl);
    const playbackUrl =
      downloaded ??
      (kind === 'recitation' && reciterSource === 'alquranCloud' ? alQuranCloudSource(sourceUrl) : sourceUrl);
    const reuseChapterSource =
      (kind === 'recitation' || leadIn) && ayah.startMs !== undefined && activeSourceUrl === playbackUrl;
    const engine = chapterAudio();
    if (reuseChapterSource) {
      enginePause();
      await engine.seekTo(startMs);
    } else {
      await engine.load(playbackUrl);
      if (mine !== token) return;
      activeSourceUrl = playbackUrl;
      if (kind === 'recitation' && ayah.startMs !== undefined) await engine.seekTo(startMs);
    }
    // A pause while loading bumps the token, so it is never overridden here.
    if (mine !== token) return;
    applyRate();
    enginePlay();
    watchForStall(mine, i, kind, retry ? 2 : 0);
    showLockScreen();
    syncTimer = setTimeout(() => {
      synced = true;
      syncTimer = null;
    }, SYNC_TIMEOUT_MS);
    loaded = true;
    usePlayer.setState({ playing: true, loading: false });
    warmWhatFollows(i, kind);
  } catch {
    if (mine === token) fail();
  }
}

/**
 * Where an AlQuranCloud ayah is played from: its copy on the phone when that is complete, else its
 * network address at once, with the copy saved behind it for next time. Throws for an address
 * outside the provider's audio CDN.
 */
function alQuranCloudSource(url: string): string {
  const local = cachedAlQuranCloudAudio(url);
  if (local) return local;
  void cacheAlQuranCloudAudio(url).catch(() => undefined);
  return url;
}

/** The local copy of a recitation file when its surah is downloaded and its list is under 7 days old. */
function downloadedCopy(url: string): string | null {
  try {
    return useDownloads.getState().localAudio(url);
  } catch {
    return null;
  }
}

/** Gets a remote file ready ahead of its turn. Engines without the ability (tests) skip it. */
function warm(url: string, opts?: { large?: boolean }): void {
  try {
    // A downloaded file loads from the phone at once: there is nothing to buffer.
    if (downloadedCopy(url)) return;
    // Before the first Play there is no engine yet, and none is made here: making one claims the audio session.
    if (chapterEngine) chapterEngine.preload?.(url, opts);
    else warmAudio(url, opts);
  } catch {
    // Warming is only ever a head start.
  }
}

/** Gets one ayah's own file ready: in AlQuranCloud's own cache, or through the engine. */
function warmAyahFile(ayah: AyahAudio | undefined): void {
  if (!ayah || downloadedCopy(ayah.url)) return;
  try {
    if (useReaderSettings.getState().reciterSource === 'alquranCloud') {
      if (!cachedAlQuranCloudAudio(ayah.url)) void cacheAlQuranCloudAudio(ayah.url).catch(() => undefined);
      return;
    }
  } catch {
    return;
  }
  warm(ayah.url);
}

/**
 * While step `kind` of ayah `i` plays, gets ready what the player will load when it ends (the same
 * choice onChapterStatus makes), so that handover is not a cold start. An ayah of a shared
 * chapter file needs nothing: its file is already loaded.
 */
function warmWhatFollows(i: number, kind: 'recitation' | 'translation' | 'bismillah'): void {
  const ayah = ayahs[i];
  if (!ayah) return;
  if (kind === 'bismillah') {
    if (ayah.startMs === undefined) warmAyahFile(ayah);
    return;
  }
  const { range, cursor } = usePlayer.getState();
  if (!range || !cursor) return;
  const prefs = currentPrefs();
  if (kind === 'recitation' && prefs.translationAudio && cursor.ayahRep >= prefs.repeatAyah) {
    const english = translationUrl(ayah.verseKey);
    if (english) {
      warm(english);
      saveFurtherAyat(cursor, range, prefs);
      return;
    }
  }
  warmNextAyah(i, kind, cursor, range, prefs);
  saveFurtherAyat(cursor, range, prefs);
}

/**
 * Saves the next two ayat to the phone while this one plays: a short ayah can end before the one
 * after it has arrived. AlQuranCloud ayat have their own cache.
 */
function saveFurtherAyat(from: Cursor, range: { first: number; last: number }, prefs: PlaybackPrefs): void {
  if (useReaderSettings.getState().reciterSource === 'alquranCloud') return;
  let at = from;
  for (let ahead = 0; ahead < 2; ahead += 1) {
    // Past any repeats of this ayah, which load nothing.
    const next = nextCursor({ ...at, ayahRep: prefs.repeatAyah }, range, prefs);
    if (next === 'end') return;
    const ayah = ayahs[next.index];
    if (ayah && ayah.startMs === undefined && !downloadedCopy(ayah.url)) saveAhead(ayah.url);
    at = next;
  }
}

function warmNextAyah(
  i: number,
  kind: 'recitation' | 'translation',
  cursor: Cursor,
  range: { first: number; last: number },
  prefs: PlaybackPrefs,
): void {
  const next = nextCursor(cursor, range, prefs);
  if (next === 'end') return;
  // A repeat of the loaded ayah rewinds it; nothing is loaded.
  if (next.index === i && kind === 'recitation') return;
  const following = ayahs[next.index];
  if (following && following.startMs === undefined) warmAyahFile(following);
}

let warmedStart: string | null = null;

/**
 * Called when a surah's recitation list is in hand and nothing is being recited: gets ready what
 * Play would start with (the reciter's basmala where one is recited, and the first ayah), so the
 * first press is not a cold start. It makes no sound. Asking again for the same list does nothing.
 */
export function warmChapterStart(chapter: number, list: AyahAudio[]): void {
  const first = list[0];
  if (!first) return;
  // What is being recited keeps the head start: at most two files are kept warm.
  if (usePlayer.getState().verseKey !== null) return;
  const id = `${chapter}|${first.url}`;
  if (warmedStart === id) return;
  warmedStart = id;
  try {
    if (first.verseKey.endsWith(':1')) {
      const known = bismillahCached(chapter);
      if (typeof known === 'string') warm(known);
      else if (known === undefined) {
        void bismillahFor(chapter)
          .then((url) => {
            if (url && warmedStart === id && usePlayer.getState().verseKey === null) warm(url);
          })
          .catch(() => undefined);
      }
    }
    // A whole-surah file is large; the engine warms it only where that buffers a few seconds.
    if (first.startMs !== undefined) warm(first.url, { large: true });
    else warmAyahFile(first);
  } catch {
    // Play still works from cold.
  }
}

/** Longest silence between two ayat of one file that is simply played through. */
const MAX_FLOW_GAP_MS = 10_000;
/** How far the next ayah's start may sit before this one's end and still be the same stream. */
const MAX_FLOW_OVERLAP_MS = 500;

/**
 * True when ayah `to` follows ayah `from` in the same chapter file: the audio can simply keep playing.
 * Most recordings leave a breath of silence between ayat, so a gap is the normal case. Pausing and
 * seeking there instead replays the last moments of the ayah (the status tick lands past its end),
 * adds a gap while the stream rebuffers, and leaves the highlight behind the voice.
 */
function flowsInto(from: number, to: number): boolean {
  const a = ayahs[from];
  const b = ayahs[to];
  if (!a || !b || to !== from + 1 || a.url !== b.url) return false;
  if (a.endMs === undefined || b.startMs === undefined || activeSourceUrl === null) return false;
  const gap = b.startMs - a.endMs;
  return gap >= -MAX_FLOW_OVERLAP_MS && gap <= MAX_FLOW_GAP_MS && b.startMs > (a.startMs ?? 0);
}

/**
 * The status reports where the audio was, and the next report is a full interval away, so a change
 * is otherwise seen up to an interval late. Looking half an interval ahead centres the highlight on the voice.
 */
function lookAheadMs(s: EngineStatus): number {
  return s.playing ? (STATUS_INTERVAL_MS / 2) * currentPrefs().rate : 0;
}

/**
 * Where the playing ayah gives way, in the file's own time. When the next step is simply the next
 * ayah of the same file, that is the moment the next ayah starts, so this one stays lit through the
 * silence after it and the highlight moves with the voice. Otherwise it is this ayah's own end.
 */
function ayahHandover(): { atMs: number; flows: boolean } | null {
  const current = ayahs[index];
  if (current?.endMs === undefined) return null;
  const { range, cursor } = usePlayer.getState();
  const prefs = currentPrefs();
  const own = { atMs: current.endMs, flows: false };
  if (!range || !cursor) return own;
  if (prefs.translationAudio && cursor.ayahRep >= prefs.repeatAyah && translationUrl(current.verseKey)) return own;
  const next = nextCursor(cursor, range, prefs);
  if (next === 'end' || !flowsInto(index, next.index)) return own;
  return { atMs: ayahs[next.index].startMs ?? current.endMs, flows: true };
}

/** Moves the highlight to the next ayah of the playing chapter file without touching the audio. */
function continueInto(i: number, positionMs: number): void {
  token += 1;
  index = i;
  synced = true;
  syncTargetMs = positionMs;
  failed = false;
  clearSyncTimer();
  resetClock();
  usePlayer.setState({ verseKey: ayahs[i].verseKey, word: null, phase: 'recitation' });
}

/** Plays the loaded ayah again from its start, without reloading the source. */
async function rewindAyah(): Promise<void> {
  const mine = ++token;
  synced = false;
  failed = false;
  clearSyncTimer();
  syncTargetMs = ayahs[index]?.startMs ?? 0;
  usePlayer.setState({ word: null });
  try {
    const engine = chapterAudio();
    await engine.seekTo(ayahs[index]?.startMs ?? 0);
    if (mine !== token) return;
    // Paused (or a word clip started) during the seek: stay paused at the start; toggle resumes.
    if (!usePlayer.getState().playing) return;
    applyRate();
    enginePlay();
    syncTimer = setTimeout(() => {
      synced = true;
      syncTimer = null;
    }, SYNC_TIMEOUT_MS);
    usePlayer.setState({ playing: true });
  } catch {
    if (mine === token) fail();
  }
}

function onChapterStatus(s: EngineStatus): void {
  const { verseKey, loading } = usePlayer.getState();
  if (verseKey === null || loading || index < 0) return;
  if (s.error !== null) {
    if (!failed) fail();
    return;
  }
  if (failed) return;
  lastStatus = s;
  if (!synced) {
    if (s.didJustFinish || Math.abs(s.positionMs - syncTargetMs) > SYNC_WINDOW_MS) return;
    synced = true;
    clearSyncTimer();
  }
  let phase = usePlayer.getState().phase;
  const leadInEnd = phase === 'bismillah' ? ayahs[index]?.startMs : undefined;
  if (leadInEnd !== undefined && s.positionMs >= leadInEnd) {
    // The basmala at the top of a surah file has played; its first ayah follows in the same file.
    phase = 'recitation';
    syncTargetMs = leadInEnd;
    usePlayer.setState({ phase });
    showLockScreen();
  }
  const handover = phase === 'recitation' ? ayahHandover() : null;
  // Only a handover that keeps playing may be taken early; one that seeks would clip the ayah's last moment.
  const intervalFinished =
    handover !== null && s.positionMs + (handover.flows ? lookAheadMs(s) : 0) >= handover.atMs;
  if (s.didJustFinish || intervalFinished) {
    clearOutsidePause();
    const { range, cursor } = usePlayer.getState();
    // After the last recitation of an ayah, its English reading plays before the next step.
    const prefs = currentPrefs();
    if (phase === 'bismillah') {
      // The basmala is done; the ayah itself follows without another basmala.
      usePlayer.setState({ phase: 'recitation' });
      bismillahDone = true;
      void startAyah(index);
      return;
    }
    if (phase === 'recitation' && prefs.translationAudio && cursor && cursor.ayahRep >= prefs.repeatAyah && translationUrl(ayahs[index].verseKey)) {
      void startAyah(index, 'translation');
      return;
    }
    const wasTranslation = phase === 'translation';
    if (wasTranslation) usePlayer.setState({ phase: 'recitation' });
    const next = range && cursor ? nextCursor(cursor, range, currentPrefs()) : 'end';
    if (next !== 'end') {
      usePlayer.setState({ cursor: next });
      if (next.index === index && loaded && !wasTranslation) void rewindAyah();
      else if (intervalFinished && !wasTranslation && flowsInto(index, next.index)) {
        continueInto(next.index, s.positionMs);
        // Same report, new ayah: light its word at once, and step again if the audio is already past it
        // (a very short ayah, or a jump made from the lock screen).
        onChapterStatus({ ...s, didJustFinish: false });
      } else void startAyah(next.index);
    } else {
      const finishedChapter = usePlayer.getState().chapter;
      const finishedWholeSurah = range?.first === 0 && range?.last === ayahs.length - 1;
      const sleepOption = useSleepTimer.getState().option;
      if (sleepOption === 'surah') {
        useSleepTimer.getState().clear();
      }
      token += 1;
      clearSyncTimer();
      loaded = false;
      activeSourceUrl = null;
      // The engine stopped by itself at the end; nothing to confirm.
      commanded = false;
      confirmed = true;
      clearConfirmTimer();
      chapterEngine?.hideFromLockScreen();
      resetClock();
      usePlayer.setState({ playing: false, verseKey: null, word: null, cursor: null });

      if (sleepOption !== 'surah' && prefs.autoAdvance && finishedWholeSurah && finishedChapter !== null && finishedChapter >= 1 && finishedChapter < 114) {
        const nextChapter = finishedChapter + 1;
        const reciterId = useReaderSettings.getState().reciterId;
        const reciterKind = useReaderSettings.getState().reciterKind;
        const reciterSource = useReaderSettings.getState().reciterSource;
        const chapters = queryClient.getQueryData<Chapter[]>(['chapters']);
        const nextSurahName = chapters?.find((c) => c.id === nextChapter)?.nameSimple ?? `Surah ${nextChapter}`;
        const prevReciterName = chosenReciterName() ?? nowPlaying?.reciterName ?? null;
        // The session is held for the next surah: with the phone locked, it might not be given again.
        const ended = token;
        const letGoIfIdle = () => {
          if (token === ended) chapterEngine?.letGo?.();
        };
        void queryClient
          .fetchQuery(recitationQuery(reciterId, nextChapter, reciterKind, reciterSource))
          .then((nextAyahs) => {
            if (nextAyahs && nextAyahs.length > 0 && !usePlayer.getState().playing) {
              void usePlayer.getState().playChapter(nextChapter, nextAyahs, undefined, {
                range: 'surah',
                meta: { surahName: nextSurahName, reciterName: prevReciterName },
              });
            } else {
              letGoIfIdle();
            }
          })
          .catch(letGoIfIdle);
      } else {
        chapterEngine?.letGo?.();
      }
    }
    return;
  }
  followEnginePlaying(s);
  const displayAyah = ayahs[index];
  const intervalStart = displayAyah.startMs;
  const intervalEnd = displayAyah.endMs;
  const isChapterInterval =
    phase === 'recitation' && intervalStart !== undefined && intervalEnd !== undefined;
  // Held at the ayah's length through the breath after it, so the pill never reads past the end.
  const displayPosition = isChapterInterval ? Math.min(intervalEnd - intervalStart, Math.max(0, s.positionMs - intervalStart)) : s.positionMs;
  const leadInClock = phase === 'bismillah' && intervalStart !== undefined;
  const displayDuration = isChapterInterval ? intervalEnd - intervalStart : leadInClock ? intervalStart : s.durationMs ?? 0;
  publishClock(displayPosition, displayDuration);
  // The English reading and the Bismillah have no word timings of this ayah: it stays lit, no single word does.
  const word = usePlayer.getState().phase === 'recitation' ? wordAt(ayahs[index].segments, s.positionMs + lookAheadMs(s)) : null;
  if (word !== usePlayer.getState().word) usePlayer.setState({ word });
}

/** Mirrors a play or pause made outside the app (see `commanded` above). */
function followEnginePlaying(s: EngineStatus): void {
  if (s.busy) {
    // Still loading or buffering: whatever it said before is not its last word.
    clearConfirmTimer();
    return;
  }
  if (!confirmed) {
    if (s.playing === commanded) {
      confirmed = true;
      clearConfirmTimer();
      return;
    }
    const left = commandedAt + CONFIRM_DEADLINE_MS - Date.now();
    if (left > 0) {
      // A paused engine may report nothing more, so the deadline also runs on a timer.
      if (confirmTimer === null) {
        const mine = token;
        const playing = s.playing;
        confirmTimer = setTimeout(() => {
          confirmTimer = null;
          if (mine !== token || confirmed) return;
          confirmed = true;
          followOutside(playing);
        }, left);
      }
      return;
    }
    confirmed = true;
    clearConfirmTimer();
  }
  followOutside(s.playing);
}

/** Applies a play or pause that someone outside the app made (the engine has confirmed earlier commands). */
function followOutside(playing: boolean): void {
  if (playing) {
    clearOutsidePause();
    if (!usePlayer.getState().playing && loaded) {
      commanded = true;
      setResumeAfterWord(false);
      usePlayer.setState({ playing: true });
    }
    return;
  }
  if (!usePlayer.getState().playing || outsidePauseTimer !== null) return;
  const mine = token;
  outsidePauseTimer = setTimeout(() => {
    outsidePauseTimer = null;
    if (mine !== token || !confirmed || !usePlayer.getState().playing) return;
    if (stoppedAtFileEnd()) {
      onChapterStatus({ ...(lastStatus as EngineStatus), playing: false, didJustFinish: true });
      return;
    }
    commanded = false;
    setResumeAfterWord(false);
    usePlayer.setState({ playing: false });
  }, OUTSIDE_PAUSE_GRACE_MS);
}

/** Whether the engine's last report put a file of its own (not a span of a surah file) at its end. */
function stoppedAtFileEnd(): boolean {
  const s = lastStatus;
  if (!s || s.playing || s.busy) return false;
  const phase = usePlayer.getState().phase;
  if (phase === 'recitation' && ayahs[index]?.startMs !== undefined) return false;
  if (s.durationMs !== undefined && s.durationMs > 0) return s.positionMs >= s.durationMs - END_SLACK_MS;
  // Files without a length header (Quran.com's Shuraym) can leave iOS with no duration: past the
  // last recited word is then the end.
  const lastWordEnd = phase === 'recitation' ? ayahs[index]?.segments.at(-1)?.endMs : undefined;
  return lastWordEnd !== undefined && s.positionMs >= lastWordEnd;
}

function resumeChapterAfterWord(): void {
  if (!resumeAfterWord) return;
  setResumeAfterWord(false);
  if (!chapterEngine) return;
  enginePlay();
  usePlayer.setState({ playing: true });
}

function onWordStatus(s: EngineStatus): void {
  if (s.error !== null) {
    if (wordFailed) return;
    wordFailed = true;
    wordEngine?.pause();
    resumeChapterAfterWord();
    wordEngine?.letGo?.();
    void haptics.warn();
    return;
  }
  if (s.didJustFinish) {
    resumeChapterAfterWord();
    wordEngine?.letGo?.();
  }
}

export const usePlayer = create<PlayerState>()((set, get) => ({
  ...IDLE,
  canSetRate: true,

  async playChapter(chapter, list, fromKey, opts) {
    // Create the engines first: the first creation resets the player (setEngine), which would
    // otherwise cancel this very play on the first Play after launch.
    chapterAudio();
    ensureAppStateListener();
    followReciterChoice();
    setResumeAfterWord(false);
    prefsOverride = opts?.prefs ?? null;
    if (opts?.meta) {
      nowPlaying = { chapter, surahName: opts.meta.surahName ?? null, reciterName: opts.meta.reciterName ?? null };
    } else if (nowPlaying?.chapter !== chapter) {
      nowPlaying = null;
    }
    const t = token + 1;
    const found = fromKey ? list.findIndex((a) => a.verseKey === fromKey) : 0;
    let start = Math.max(found, 0);
    token += 1;
    if (list.length === 0) {
      ayahs = [];
      activeSourceUrl = null;
      index = -1;
      loaded = false;
      set({ ...IDLE, chapter });
      return;
    }
    ayahs = list;
    // Its head start is used up; the next time the list is in hand it is warmed again.
    warmedStart = null;
    const kind = opts?.range ?? (fromKey ? 'from' : 'surah');
    const range = rangeBounds(kind, start, list.length, opts?.bounds);
    // A page or custom range starts at its first ayah unless the caller named one inside it
    // (a repeat change restarting at the current ayah).
    if ((kind === 'page' || kind === 'custom') && (!fromKey || start < range.first || start > range.last)) start = range.first;
    const cached = bismillahCached(chapter);
    if (cached !== undefined) {
      bismillahUrl = cached;
    } else {
      // Not known yet: it is one more request (the reciter's Al-Fatihah list).
      bismillahUrl = null;
      const lookup = bismillahFor(chapter);
      if (start === 0 && list[0].verseKey.endsWith(':1')) {
        // This start opens with the basmala: wait for it, but only briefly. Past that the surah
        // starts without it rather than keeping the listener waiting on the network.
        let timer: ReturnType<typeof setTimeout> | null = null;
        const gaveUp = new Promise<undefined>((resolve) => {
          timer = setTimeout(() => resolve(undefined), BISMILLAH_WAIT_MS);
        });
        const answer = await Promise.race([lookup, gaveUp]);
        if (timer !== null) clearTimeout(timer);
        if (t !== token) return;
        if (answer !== undefined) bismillahUrl = answer;
        // A late answer is kept for a later pass, once this one has moved past the first ayah.
        else void lookup.then((url) => { if (ayahs === list && index > 0) bismillahUrl = url; }).catch(() => undefined);
      } else {
        // Starting further in: no basmala now, so nothing waits. Kept for a later pass from the top.
        void lookup.then((url) => { if (ayahs === list) bismillahUrl = url; }).catch(() => undefined);
      }
    }
    set({
      chapter,
      verseKey: list[start].verseKey,
      word: null,
      playing: false,
      loading: true,
      range,
      cursor: { index: start, ayahRep: 1, rangeRep: 1 },
    });
    await startAyah(start);
  },

  toggle() {
    if (ayahs.length === 0) return;
    if (get().playing) {
      // pause() also cancels the next ayah if it is still loading.
      get().pause();
      return;
    }
    if (get().loading) return;
    if (get().verseKey !== null && loaded) {
      enginePlay();
      set({ playing: true });
      return;
    }
    if (get().verseKey !== null && index >= 0) {
      void startAyah(index);
      return;
    }
    // After the end: play the range again from its start.
    const first = get().range?.first ?? 0;
    set({ cursor: { index: first, ayahRep: 1, rangeRep: 1 } });
    void startAyah(first);
  },

  stop() {
    token += 1;
    resetClock();
    failed = false;
    clearSyncTimer();
    setResumeAfterWord(false);
    loaded = false;
    activeSourceUrl = null;
    prefsOverride = null;
    nowPlaying = null;
    ayahs = [];
    index = -1;
    enginePause();
    chapterEngine?.hideFromLockScreen();
    wordEngine?.pause();
    chapterEngine?.letGo?.();
    wordEngine?.letGo?.();
    set(IDLE);
  },

  pause() {
    // A word clip playing over the chapter must not bring it back when it ends.
    setResumeAfterWord(false);
    if (get().loading) {
      token += 1;
      clearSyncTimer();
      loaded = false;
      enginePause();
      set({ playing: false, loading: false, word: null });
      return;
    }
    if (get().playing) {
      enginePause();
      set({ playing: false });
    }
  },

  setRange(kind, bounds) {
    if (ayahs.length === 0 || index < 0) return;
    set({ range: rangeBounds(kind, index, ayahs.length, bounds), cursor: { index, ayahRep: 1, rangeRep: 1 } });
  },

  async playWord(url) {
    // A separate player: it never touches the lock screen, which stays with the chapter.
    chapterAudio();
    const wasPlaying = get().playing;
    if (wasPlaying) {
      enginePause();
      // Marked first, so nothing sees the recitation as paused before it is known to be an interlude.
      setResumeAfterWord(true);
      set({ playing: false });
    }
    wordFailed = false;
    const mine = token;
    const engine = wordAudio();
    try {
      await engine.load(url);
      if (mine !== token) return;
      engine.play();
    } catch {
      if (mine !== token) return;
      setResumeAfterWord(false);
      if (wasPlaying) {
        enginePlay();
        set({ playing: true });
      }
      void haptics.warn();
    }
  },
}));

// A speed change while a chapter is out takes effect at once (an override from playChapter wins).
usePlayback.subscribe(() => {
  if (usePlayer.getState().chapter !== null && prefsOverride === null) applyRate();
});

// Continue follows the recitation: once no reader is open, the saved place moves with each new
// ayah. An open reader saves its own position (even while another surah's recitation plays, so the
// saved place stays the surah being read). With the phone locked, a reader of the playing surah
// saved once and the recitation goes on, so Continue follows it; a recitation of another surah
// never takes the place of the surah open in the reader.
usePlayer.subscribe((s, prev) => {
  if (s.chapter === null || s.verseKey === null || s.verseKey === prev.verseKey) return;
  if (isAnyReaderMounted() && (AppState.currentState === 'active' || !isReaderMounted(s.chapter))) return;
  const position = useReaderPosition.getState();
  // Null means sign-out cleared it; never bring a previous user's place back.
  if (position.lastReaderPath === null) return;
  position.set(`/reader/${s.chapter}?verse=${s.verseKey.split(':')[1]}`);
});

