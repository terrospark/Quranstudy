import { create } from 'zustand';

/**
 * Where the ayah now playing is, for the reader's audio pill. A store of its own, read only by
 * the pill, so the player's per-100 ms status never re-renders a list or a tile.
 */
export const useAudioClock = create<{ positionMs: number; durationMs: number }>()(() => ({ positionMs: 0, durationMs: 0 }));

const MIN_GAP_MS = 500;
let lastPublished = 0;

/** Stores a reading, at most once every 500 ms. */
export function publishClock(positionMs: number, durationMs: number, now: number = Date.now()): void {
  if (now - lastPublished < MIN_GAP_MS) return;
  lastPublished = now;
  useAudioClock.setState({ positionMs, durationMs });
}

export function resetClock(): void {
  lastPublished = 0;
  useAudioClock.setState({ positionMs: 0, durationMs: 0 });
}

/** `m:ss`; anything that is not a time reads 0:00. */
export function formatClock(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '0:00';
  const total = Math.floor(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
