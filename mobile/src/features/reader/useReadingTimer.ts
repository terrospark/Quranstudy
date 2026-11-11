import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useLogReadingTime } from '../../api/reading';

export const FLUSH_MS = 60_000;
export const MIN_SECONDS = 5;

/**
 * Counts foreground seconds while a reader is mounted and posts them to the learner's reading
 * time: every minute, when the app leaves the foreground, and on unmount. Spans under
 * MIN_SECONDS are dropped. Without a learner nothing is counted.
 */
export function useReadingTimer(learnerId: string | null): void {
  const { mutate } = useLogReadingTime(learnerId);
  useEffect(() => {
    if (!learnerId) return;
    let start: number | null = Date.now();
    const flush = () => {
      if (start === null) return;
      const seconds = Math.round((Date.now() - start) / 1000);
      start = Date.now();
      if (seconds >= MIN_SECONDS) mutate(seconds);
    };
    const close = () => {
      flush();
      start = null;
    };
    const interval = setInterval(flush, FLUSH_MS);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        if (start === null) start = Date.now();
      } else {
        close();
      }
    });
    return () => {
      clearInterval(interval);
      sub.remove();
      close();
    };
  }, [learnerId, mutate]);
}
