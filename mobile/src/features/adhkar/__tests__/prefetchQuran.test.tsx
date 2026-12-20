import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { HISN } from '../hisn.generated';
import { CH_MORNING_EVENING } from '../logic';
import { DAILY_CHAPTERS, PREFETCH_DELAY_MS, quranRangesOf, usePrefetchAdhkarQuran } from '../prefetchQuran';

describe('quranRangesOf', () => {
  it('lists each Quran range of the daily chapters once, Ayat al-Kursi among them', () => {
    const ranges = quranRangesOf(HISN, DAILY_CHAPTERS);
    expect(ranges.length).toBeGreaterThan(0);
    expect(ranges).toContainEqual([2, 255, 255]);
    expect(new Set(ranges.map((r) => r.join(':'))).size).toBe(ranges.length);
  });

  it('gives nothing for a chapter without Quran parts or an unknown id', () => {
    const noQuran = HISN.find((c) => c.items.every((i) => i.parts.every((p) => p.kind !== 'quran')))!;
    expect(quranRangesOf(HISN, [noQuran.id, 9999])).toEqual([]);
    expect(quranRangesOf(HISN, [CH_MORNING_EVENING]).length).toBeGreaterThan(0);
  });
});

describe('usePrefetchAdhkarQuran', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const setup = async (ready: boolean) => {
    const client = new QueryClient();
    const spy = jest.spyOn(client, 'prefetchQuery').mockResolvedValue(undefined);
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const hook = await renderHook(({ r }: { r: boolean }) => usePrefetchAdhkarQuran(r), { wrapper, initialProps: { r: ready } });
    return { spy, hook };
  };

  it('waits, then asks for every daily passage through the verse-range query', async () => {
    const { spy } = await setup(true);
    jest.advanceTimersByTime(PREFETCH_DELAY_MS - 1);
    expect(spy).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(spy).toHaveBeenCalledTimes(quranRangesOf(HISN, DAILY_CHAPTERS).length);
    expect(spy.mock.calls.map(([q]) => (q as { queryKey: unknown[] }).queryKey)).toContainEqual(['verse-range', 2, 255, 255, 20]);
  });

  it('asks for nothing until ready, and nothing if unmounted before the delay', async () => {
    const { spy, hook } = await setup(false);
    jest.advanceTimersByTime(PREFETCH_DELAY_MS * 2);
    expect(spy).not.toHaveBeenCalled();
    await hook.rerender({ r: true });
    await hook.unmount();
    jest.advanceTimersByTime(PREFETCH_DELAY_MS * 2);
    expect(spy).not.toHaveBeenCalled();
  });
});
