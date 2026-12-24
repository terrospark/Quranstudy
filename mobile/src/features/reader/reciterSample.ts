import { AccessibilityInfo } from 'react-native';
import { create } from 'zustand';
import { queryClient } from '../../api/queryClient';
import { recitationQuery } from '../../api/recitationQuery';
import type { AyahAudio, Reciter } from '../../api/types';
import { createReciteEngine, type AudioEngine, type EngineStatus } from '../../audio/engine';
import { usePlayer } from '../../audio/player';
import { haptics } from '../../haptics';
import { reciterText } from './reciterText';

/** A sample never runs longer than this, whatever the file says about where the ayah ends. */
export const SAMPLE_CAP_MS = 30_000;

export const sampleKey = (r: Pick<Reciter, 'id' | 'kind' | 'source'>) => `${r.source}:${r.kind}:${r.id}`;

interface ReciterSample {
  /** The recording whose sample is loading or sounding, as `sampleKey`; null when silent. */
  key: string | null;
  /** True once the sample's voice is heard; while `key` is set and this is false, it is still loading. */
  sounding: boolean;
  /** The recording whose last sample could not be played, as `sampleKey`; cleared by the next sample. */
  failed: string | null;
  /** Plays the first ayah of Al-Fatihah in this recording; asked again for the same one, stops it. */
  toggle: (r: Reciter) => Promise<void>;
  stop: () => void;
  /** Stops and lets go of the audio player; called when the list closes. */
  close: () => void;
}

let engine: AudioEngine | null = null;
let unsubscribe: (() => void) | null = null;
let token = 0;
let sounding = false;
let endMs: number | null = null;
let cap: ReturnType<typeof setTimeout> | null = null;

/** Stops the sample and says so: a buzz, a line on screen, and the same words for a screen reader. */
function fail(key: string | null): void {
  void haptics.warn();
  useReciterSample.getState().stop();
  useReciterSample.setState({ failed: key });
  AccessibilityInfo.announceForAccessibility(reciterText.sampleFailed);
}

function onStatus(s: EngineStatus): void {
  if (!sounding) return;
  if (s.error !== null) {
    fail(useReciterSample.getState().key);
    return;
  }
  if (s.didJustFinish || (endMs !== null && s.positionMs >= endMs)) useReciterSample.getState().stop();
}

function adopt(next: AudioEngine): AudioEngine {
  unsubscribe?.();
  engine = next;
  unsubscribe = next.onStatus(onStatus);
  return next;
}

/** Tests pass a fake; the app makes its own player on first use, apart from the recitation's. */
export function setSampleEngine(next: AudioEngine | null): void {
  unsubscribe?.();
  unsubscribe = null;
  engine = null;
  if (next) adopt(next);
}

function halt(): void {
  token += 1;
  sounding = false;
  endMs = null;
  if (cap !== null) clearTimeout(cap);
  cap = null;
  engine?.pause();
}

export const useReciterSample = create<ReciterSample>()((set, get) => ({
  key: null,
  sounding: false,
  failed: null,
  async toggle(r) {
    const key = sampleKey(r);
    if (get().key === key) {
      get().stop();
      return;
    }
    halt();
    const mine = token;
    set({ key, sounding: false, failed: null });
    // One voice at a time: a recitation in progress waits, and can be resumed afterwards.
    usePlayer.getState().pause();
    try {
      const ayahs = await queryClient.fetchQuery<AyahAudio[]>(recitationQuery(r.id, 1, r.kind, r.source));
      if (mine !== token) return;
      const first = ayahs.find((a) => a.verseKey === '1:1') ?? ayahs[0];
      if (!first?.url) throw new Error('No sample for this reciter');
      const player = engine ?? adopt(createReciteEngine());
      await player.load(first.url);
      if (mine !== token) return;
      if (first.startMs) await player.seekTo(first.startMs);
      if (mine !== token) return;
      endMs = first.endMs ?? null;
      sounding = true;
      player.play();
      set({ sounding: true });
      cap = setTimeout(() => {
        if (mine === token) get().stop();
      }, SAMPLE_CAP_MS);
    } catch {
      if (mine !== token) return;
      fail(key);
    }
  },
  stop() {
    halt();
    if (get().key !== null || get().sounding) set({ key: null, sounding: false });
  },
  close() {
    get().stop();
    unsubscribe?.();
    unsubscribe = null;
    engine?.release();
    engine = null;
  },
}));
