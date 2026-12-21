import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { verseRangeQuery } from '../../api/queries';
import { HISN } from './hisn.generated';
import { CH_AFTER_SALAH, CH_MORNING_EVENING, CH_SLEEP } from './logic';
import type { HisnChapter } from './types';

/** The chapters Today opens every day: their Quran passages are fetched ahead so they open offline. */
export const DAILY_CHAPTERS = [CH_MORNING_EVENING, CH_SLEEP, CH_AFTER_SALAH] as const;

/** Waits this long after launch, so the fetch never competes with Today's own first request. */
export const PREFETCH_DELAY_MS = 4000;

/** Each distinct Quran range (chapter, first ayah, last ayah) in the given chapters, in book order. */
export function quranRangesOf(chapters: readonly HisnChapter[], ids: readonly number[]): [number, number, number][] {
  const seen = new Set<string>();
  const out: [number, number, number][] = [];
  for (const id of ids)
    for (const item of chapters.find((c) => c.id === id)?.items ?? [])
      for (const p of item.parts)
        if (p.kind === 'quran') {
          const key = `${p.chapter}:${p.from}-${p.to}`;
          if (!seen.has(key)) {
            seen.add(key);
            out.push([p.chapter, p.from, p.to]);
          }
        }
  return out;
}

/**
 * Fetches the Quran passages of the daily adhkar (Ayat al-Kursi, the last three surahs and the rest)
 * once per launch, through the same query QuranPart reads, so they are in the on-device cache (kept at
 * most 7 days, ADR 0004) before the Learner opens them offline. Already cached passages are not asked again.
 */
export function usePrefetchAdhkarQuran(ready: boolean): void {
  const client = useQueryClient();
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      for (const [chapter, from, to] of quranRangesOf(HISN, DAILY_CHAPTERS))
        void client.prefetchQuery(verseRangeQuery(chapter, from, to)).catch(() => undefined);
    }, PREFETCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [client, ready]);
}
