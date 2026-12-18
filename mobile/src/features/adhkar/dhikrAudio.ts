import { AccessibilityInfo } from 'react-native';
import { create } from 'zustand';
import { createExpoEngine, type AudioEngine, type EngineStatus } from '../../audio/engine';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { saveDhikrAudio, savedDhikrAudio } from './audioFiles';

/** A dhikr's recording: its id in the book and where the file is. */
export interface DhikrTrack {
  id: number;
  url: string;
}

interface DhikrAudio {
  /** The dhikr whose recording is loading or sounding; null when silent. */
  current: number | null;
  /** True once the voice is heard; while `current` is set and this is false, it is still loading. */
  sounding: boolean;
  /** True while a whole chapter is being read, one dhikr after another. */
  all: boolean;
  /** The dhikr whose recording could not be played; cleared by the next one. */
  failed: number | null;
  /** Plays one dhikr; asked for the one sounding (alone or in a chapter read through), stops. */
  toggle: (track: DhikrTrack) => void;
  /** Reads these adhkar in turn, starting with the first; asked again while reading, stops. */
  playAll: (tracks: DhikrTrack[]) => void;
  stop: () => void;
  /** Stops and lets go of the audio player; called when the chapter closes. */
  close: () => void;
}

let engine: AudioEngine | null = null;
let unsubscribe: (() => void) | null = null;
let token = 0;
let sounding = false;
/** True once the current recording has been heard playing. */
let heard = false;
/** The adhkar still to read after the current one, when reading a whole chapter. */
let queue: DhikrTrack[] = [];
let endTimer: ReturnType<typeof setTimeout> | null = null;
/**
 * iOS can stop a file at its end without the didJustFinish that should follow (a file whose
 * length is only estimated). A recording heard playing that then stands still, neither loading
 * nor buffering, this long has ended; otherwise Listen would only stop a silent recording.
 */
export const STILL_END_MS = 700;

function clearEndTimer(): void {
  if (endTimer) clearTimeout(endTimer);
  endTimer = null;
}

function fail(id: number | null): void {
  void haptics.warn();
  useDhikrAudio.getState().stop();
  useDhikrAudio.setState({ failed: id });
  AccessibilityInfo.announceForAccessibility?.(copy.adhkar.audioError);
}

function finished(): void {
  clearEndTimer();
  const next = queue.shift();
  if (next) void start(next);
  else useDhikrAudio.getState().stop();
}

function onStatus(s: EngineStatus): void {
  if (!sounding) return;
  if (s.error !== null) {
    fail(useDhikrAudio.getState().current);
    return;
  }
  if (s.didJustFinish) {
    finished();
    return;
  }
  if (s.playing) {
    heard = true;
    clearEndTimer();
    return;
  }
  if (!heard || s.busy || endTimer) return;
  const mine = token;
  endTimer = setTimeout(() => {
    endTimer = null;
    if (mine === token && sounding) finished();
  }, STILL_END_MS);
}

function adopt(next: AudioEngine): AudioEngine {
  unsubscribe?.();
  engine = next;
  unsubscribe = next.onStatus(onStatus);
  return next;
}

/** Tests pass a fake; the app makes its own player on first use, apart from the recitation's. */
export function setDhikrEngine(next: AudioEngine | null): void {
  unsubscribe?.();
  unsubscribe = null;
  engine = null;
  if (next) adopt(next);
}

function halt(): void {
  token += 1;
  sounding = false;
  heard = false;
  clearEndTimer();
  engine?.pause();
}

/** Keeps a recording on the phone for next time; a failure only means it streams again. */
function keep(track: DhikrTrack): void {
  void saveDhikrAudio(track.id, track.url).catch(() => undefined);
}

async function start(track: DhikrTrack): Promise<void> {
  halt();
  const mine = token;
  useDhikrAudio.setState({ current: track.id, sounding: false, failed: null });
  // One voice at a time: a recitation in progress waits, and can be resumed afterwards.
  usePlayer.getState().pause();
  try {
    // Saved on the phone, it plays from there; otherwise it streams at once and is saved meanwhile,
    // so the voice never waits for a whole file to download.
    const saved = savedDhikrAudio(track.id);
    if (!saved) keep(track);
    const player = engine ?? adopt(createExpoEngine({ keepSession: true }));
    await player.load(saved ?? track.url);
    if (mine !== token) return;
    sounding = true;
    player.play();
    useDhikrAudio.setState({ sounding: true });
    // Reading a chapter: the next recording is fetched while this one sounds.
    const next = queue[0];
    if (next && !savedDhikrAudio(next.id)) keep(next);
  } catch {
    if (mine === token) fail(track.id);
  }
}

export const useDhikrAudio = create<DhikrAudio>()((set, get) => ({
  current: null,
  sounding: false,
  all: false,
  failed: null,
  toggle(track) {
    if (get().current === track.id) {
      get().stop();
      return;
    }
    queue = [];
    set({ all: false });
    void start(track);
  },
  playAll(tracks) {
    if (get().all) {
      get().stop();
      return;
    }
    const [first, ...rest] = tracks;
    if (!first) return;
    queue = rest;
    set({ all: true });
    void start(first);
  },
  stop() {
    halt();
    queue = [];
    const s = get();
    if (s.current !== null || s.sounding || s.all) set({ current: null, sounding: false, all: false });
  },
  close() {
    get().stop();
    unsubscribe?.();
    unsubscribe = null;
    engine?.release();
    engine = null;
  },
}));
