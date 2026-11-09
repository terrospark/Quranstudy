import { AppState } from 'react-native';
import { create } from 'zustand';

import { pickDefaultLearner } from '../api/parse';
import { queryClient } from '../api/queryClient';
import type { AyahAudio, Me } from '../api/types';
import { haptics } from '../haptics';
import { useLearner } from '../state/learner';
import { usePlayback, type PlaybackPrefs } from '../state/playback';
import { usePlayRange, type PlayRange } from '../state/playRange';
import { isReaderMounted, useReaderPosition } from '../state/readerPosition';
import { createExpoEngine, type AudioEngine, type EngineStatus } from './engine';
import { nextCursor, type Cursor } from './plan';
import { wordAt } from './wordTiming';

export type { PlayRange };

interface PlayerState {
  chapter: number | null;
  verseKey: string | null;
  word: number | null;
  playing: boolean;
  loading: boolean;
  /** Indexes into the chapter's ayahs that the recitation covers, inclusive. */
  range: { first: number; last: number } | null;
  /** The ayah playing and which repeat of it, and of the range, this is. */
  cursor: Cursor | null;
  /** False once the engine refused a speed change; the speed control hides then. */
  canSetRate: boolean;
  /**
   * `opts.range` defaults to the session's Play choice for this chapter, else 'from' with a
   * fromKey, else 'surah'. `opts.prefs` overrides the
   * active learner's saved repeat and speed for this recitation.
   */
  playChapter: (
    chapter: number,
    ayahs: AyahAudio[],
    fromKey?: string,
    opts?: { range?: PlayRange; prefs?: PlaybackPrefs },
  ) => Promise<void>;
  toggle: () => void;
  stop: () => void;
  /** Pauses the chapter (or cancels a pending ayah load) but keeps it, so toggle can resume it. */
  pause: () => void;
  playWord: (url: string) => Promise<void>;
}

const IDLE = {
  chapter: null,
  verseKey: null,
  word: null,
  playing: false,
  loading: false,
  range: null,
  cursor: null,
};

let chapterEngine: AudioEngine | null = null;
let wordEngine: AudioEngine | null = null;
let unsubscribe: (() => void)[] = [];
let appStateSub: { remove: () => void } | null = null;

let ayahs: AyahAudio[] = [];
let index = -1;
/** Bumped by every playChapter, stop and ayah load; a load that finds a newer token drops out. */
let token = 0;
/** False after an error or before the first load, so toggle reloads instead of resuming. */
let loaded = false;
/** Set while a word plays over a chapter that was playing. */
let resumeAfterWord = false;
/**
 * False from the moment an ayah is loaded until a status reports a position near the start.
 * Until then statuses may still belong to the previous source (stale position or finish).
 */
let synced = false;
const SYNC_WINDOW_MS = 500;
/** If nothing synced this long after play(), the next status is trusted anyway. */
const SYNC_TIMEOUT_MS = 1000;
let syncTimer: ReturnType<typeof setTimeout> | null = null;
/** Latches after an error so repeated error ticks do not repeat fail(). Reset by startAyah and stop. */
let failed = false;
let wordFailed = false;
/** The prefs given to playChapter, if any; otherwise the active learner's saved prefs apply. */
let prefsOverride: PlaybackPrefs | null = null;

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

function clearSyncTimer(): void {
  if (syncTimer !== null) clearTimeout(syncTimer);
  syncTimer = null;
}

/** Injects engines (tests). `word` defaults to a second engine of the same kind. */
export function setEngine(chapter: AudioEngine, word?: AudioEngine): void {
  unsubscribe.forEach((u) => u());
  chapterEngine = chapter;
  wordEngine = word ?? null;
  unsubscribe = [chapter.onStatus(onChapterStatus)];
  if (word) unsubscribe.push(word.onStatus(onWordStatus));
  ayahs = [];
  index = -1;
  loaded = false;
  synced = false;
  failed = false;
  wordFailed = false;
  clearSyncTimer();
  resumeAfterWord = false;
  prefsOverride = null;
  token += 1;
  usePlayer.setState({ ...IDLE, canSetRate: true });
}

/** The ayahs of the chapter out now (empty after stop), to restart it with new options. Not reactive. */
export function chapterAyahs(): AyahAudio[] {
  return ayahs;
}

function chapterAudio(): AudioEngine {
  if (!chapterEngine) setEngine(createExpoEngine(), createExpoEngine());
  return chapterEngine as AudioEngine;
}

function wordAudio(): AudioEngine {
  chapterAudio();
  if (!wordEngine) {
    wordEngine = createExpoEngine();
    unsubscribe.push(wordEngine.onStatus(onWordStatus));
  }
  return wordEngine;
}

function ensureAppStateListener(): void {
  if (appStateSub) return;
  appStateSub = AppState.addEventListener('change', (state) => {
    if (state === 'background') {
      resumeAfterWord = false;
      chapterEngine?.pause();
      wordEngine?.pause();
      if (usePlayer.getState().playing) usePlayer.setState({ playing: false });
    }
  });
}

function fail(): void {
  failed = true;
  clearSyncTimer();
  token += 1;
  loaded = false;
  resumeAfterWord = false;
  chapterEngine?.pause();
  usePlayer.setState({ playing: false, loading: false, word: null });
  void haptics.warn();
}

async function startAyah(i: number): Promise<void> {
  const mine = ++token;
  const ayah = ayahs[i];
  index = i;
  synced = false;
  failed = false;
  clearSyncTimer();
  usePlayer.setState({ verseKey: ayah.verseKey, word: null, loading: true });
  try {
    const engine = chapterAudio();
    await engine.load(ayah.url);
    if (mine !== token) return;
    applyRate();
    engine.play();
    syncTimer = setTimeout(() => {
      synced = true;
      syncTimer = null;
    }, SYNC_TIMEOUT_MS);
    loaded = true;
    usePlayer.setState({ playing: true, loading: false });
  } catch {
    if (mine === token) fail();
  }
}

/** Plays the loaded ayah again from its start, without reloading the source. */
async function rewindAyah(): Promise<void> {
  const mine = ++token;
  synced = false;
  failed = false;
  clearSyncTimer();
  usePlayer.setState({ word: null });
  try {
    const engine = chapterAudio();
    await engine.seekTo(0);
    if (mine !== token) return;
    applyRate();
    engine.play();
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
  if (!synced) {
    if (s.didJustFinish || s.positionMs > SYNC_WINDOW_MS) return;
    synced = true;
    clearSyncTimer();
  }
  if (s.didJustFinish) {
    const { range, cursor } = usePlayer.getState();
    const next = range && cursor ? nextCursor(cursor, range, currentPrefs()) : 'end';
    if (next !== 'end') {
      usePlayer.setState({ cursor: next });
      if (next.index === index && loaded) void rewindAyah();
      else void startAyah(next.index);
    } else {
      token += 1;
      clearSyncTimer();
      loaded = false;
      usePlayer.setState({ playing: false, verseKey: null, word: null, cursor: null });
    }
    return;
  }
  const word = wordAt(ayahs[index].segments, s.positionMs);
  if (word !== usePlayer.getState().word) usePlayer.setState({ word });
}

function resumeChapterAfterWord(): void {
  if (!resumeAfterWord) return;
  resumeAfterWord = false;
  chapterEngine?.play();
  usePlayer.setState({ playing: true });
}

function onWordStatus(s: EngineStatus): void {
  if (s.error !== null) {
    if (wordFailed) return;
    wordFailed = true;
    wordEngine?.pause();
    resumeChapterAfterWord();
    void haptics.warn();
    return;
  }
  if (s.didJustFinish) resumeChapterAfterWord();
}

export const usePlayer = create<PlayerState>()((set, get) => ({
  ...IDLE,
  canSetRate: true,

  async playChapter(chapter, list, fromKey, opts) {
    ensureAppStateListener();
    resumeAfterWord = false;
    prefsOverride = opts?.prefs ?? null;
    const found = fromKey ? list.findIndex((a) => a.verseKey === fromKey) : 0;
    const start = Math.max(found, 0);
    token += 1;
    if (list.length === 0) {
      ayahs = [];
      index = -1;
      loaded = false;
      set({ ...IDLE, chapter });
      return;
    }
    ayahs = list;
    const kind = opts?.range ?? usePlayRange.getState().rangeFor(chapter) ?? (fromKey ? 'from' : 'surah');
    const last = list.length - 1;
    const range =
      kind === 'ayah' ? { first: start, last: start } : kind === 'from' ? { first: start, last } : { first: 0, last };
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
      resumeAfterWord = false;
      chapterEngine?.pause();
      set({ playing: false });
      return;
    }
    if (get().loading) return;
    if (get().verseKey !== null && loaded) {
      chapterAudio().play();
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
    failed = false;
    clearSyncTimer();
    resumeAfterWord = false;
    loaded = false;
    prefsOverride = null;
    ayahs = [];
    index = -1;
    chapterEngine?.pause();
    wordEngine?.pause();
    set(IDLE);
  },

  pause() {
    // A word clip playing over the chapter must not bring it back when it ends.
    resumeAfterWord = false;
    if (get().loading) {
      token += 1;
      clearSyncTimer();
      loaded = false;
      chapterEngine?.pause();
      set({ playing: false, loading: false, word: null });
      return;
    }
    if (get().playing) {
      chapterEngine?.pause();
      set({ playing: false });
    }
  },

  async playWord(url) {
    const chapter = chapterAudio();
    const wasPlaying = get().playing;
    if (wasPlaying) {
      chapter.pause();
      set({ playing: false });
    }
    resumeAfterWord = resumeAfterWord || wasPlaying;
    wordFailed = false;
    const mine = token;
    const engine = wordAudio();
    try {
      await engine.load(url);
      if (mine !== token) return;
      engine.play();
    } catch {
      if (mine !== token) return;
      resumeAfterWord = false;
      if (wasPlaying) {
        chapter.play();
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

// Continue follows the recitation: once no reader for the chapter is open, the saved
// place moves with each new ayah. An open reader saves its own position.
usePlayer.subscribe((s, prev) => {
  if (s.chapter === null || s.verseKey === null || s.verseKey === prev.verseKey) return;
  if (isReaderMounted(s.chapter)) return;
  const position = useReaderPosition.getState();
  // Null means sign-out cleared it; never bring a previous user's place back.
  if (position.lastReaderPath === null) return;
  position.set(`/reader/${s.chapter}?verse=${s.verseKey.split(':')[1]}`);
});
