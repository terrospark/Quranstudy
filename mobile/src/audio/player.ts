import { AppState } from 'react-native';
import { create } from 'zustand';

import type { AyahAudio } from '../api/types';
import { haptics } from '../haptics';
import { createExpoEngine, type AudioEngine, type EngineStatus } from './engine';
import { wordAt } from './wordTiming';

interface PlayerState {
  chapter: number | null;
  verseKey: string | null;
  word: number | null;
  playing: boolean;
  loading: boolean;
  playChapter: (chapter: number, ayahs: AyahAudio[], fromKey?: string) => Promise<void>;
  toggle: () => void;
  stop: () => void;
  /** Pauses the chapter (or cancels a pending ayah load) but keeps it, so toggle can resume it. */
  pause: () => void;
  playWord: (url: string) => Promise<void>;
}

const IDLE = { chapter: null, verseKey: null, word: null, playing: false, loading: false };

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
  token += 1;
  usePlayer.setState(IDLE);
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
    if (index + 1 < ayahs.length) {
      void startAyah(index + 1);
    } else {
      token += 1;
      clearSyncTimer();
      loaded = false;
      usePlayer.setState({ playing: false, verseKey: null, word: null });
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

  async playChapter(chapter, list, fromKey) {
    ensureAppStateListener();
    resumeAfterWord = false;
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
    set({ chapter, verseKey: list[start].verseKey, word: null, playing: false, loading: true });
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
    void startAyah(get().verseKey !== null && index >= 0 ? index : 0);
  },

  stop() {
    token += 1;
    failed = false;
    clearSyncTimer();
    resumeAfterWord = false;
    loaded = false;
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
