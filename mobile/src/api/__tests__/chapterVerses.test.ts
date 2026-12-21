import { api } from '../client';
import { fetchChapterVerses } from '../queries';

jest.mock('../client', () => ({ api: jest.fn(), ApiError: class extends Error {} }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../supabase', () => ({}));
jest.mock('../../features/quranLock/sync', () => ({ unlockForToday: jest.fn() }));

const apiMock = api as jest.Mock;
const signal = new AbortController().signal;

/** What the chapter endpoint sends for one page of 50; `total` is left out to imitate an older answer. */
function page(chapter: number, n: number, pages: number, total = true) {
  const first = (n - 1) * 50 + 1;
  return {
    verses: Array.from({ length: 50 }, (_, i) => ({ id: first + i, verse_key: `${chapter}:${first + i}`, verse_number: first + i, words: [] })),
    pagination: { current_page: n, next_page: n < pages ? n + 1 : null, ...(total ? { total_pages: pages } : {}) },
  };
}
const pageOf = (path: string) => Number(/page=(\d+)/.exec(path)![1]);

beforeEach(() => apiMock.mockReset());

describe('fetchChapterVerses', () => {
  it('asks for the first page alone, then for all the rest at once: a long surah is two waits, not six', async () => {
    let inFlight = 0;
    let most = 0;
    apiMock.mockImplementation(async (path: string) => {
      inFlight += 1;
      most = Math.max(most, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      inFlight -= 1;
      return page(2, pageOf(path), 6);
    });
    const verses = await fetchChapterVerses(2, 20, signal);
    expect(apiMock.mock.calls.map(([p]) => pageOf(p))).toEqual([1, 2, 3, 4, 5, 6]);
    expect(most).toBe(5);
    // In Mushaf order whichever page answered first.
    expect(verses).toHaveLength(300);
    expect(verses.map((v) => v.verseKey)).toEqual(Array.from({ length: 300 }, (_, i) => `2:${i + 1}`));
  });

  it('keeps the ayat in order when a later page answers before an earlier one', async () => {
    apiMock.mockImplementation(async (path: string) => {
      const n = pageOf(path);
      await new Promise((r) => setTimeout(r, n === 2 ? 20 : 1));
      return page(3, n, 4);
    });
    const verses = await fetchChapterVerses(3, 20, signal);
    expect(verses.map((v) => v.verseKey)).toEqual(Array.from({ length: 200 }, (_, i) => `3:${i + 1}`));
  });

  it('asks once for a surah that fits on one page', async () => {
    apiMock.mockImplementation(async (path: string) => page(67, pageOf(path), 1));
    await fetchChapterVerses(67, 20, signal);
    expect(apiMock).toHaveBeenCalledTimes(1);
    expect(apiMock.mock.calls[0][0]).toBe('/v1/content/chapters/67/verses?language=en&translations=20&page=1&per_page=50');
  });

  it('follows next_page one page at a time when the answer gives no page count', async () => {
    let inFlight = 0;
    let most = 0;
    apiMock.mockImplementation(async (path: string) => {
      inFlight += 1;
      most = Math.max(most, inFlight);
      await new Promise((r) => setTimeout(r, 1));
      inFlight -= 1;
      return page(4, pageOf(path), 3, false);
    });
    const verses = await fetchChapterVerses(4, 20, signal);
    expect(most).toBe(1);
    expect(verses).toHaveLength(150);
  });

  it('fails as a whole when one page fails, so a surah is never shown with a gap', async () => {
    apiMock.mockImplementation(async (path: string) => {
      if (pageOf(path) === 4) throw new Error('offline');
      return page(2, pageOf(path), 6);
    });
    await expect(fetchChapterVerses(2, 20, signal)).rejects.toThrow('offline');
  });

  it('hands over the first page before the others have answered', async () => {
    const events: string[] = [];
    apiMock.mockImplementation(async (path: string) => {
      const n = pageOf(path);
      await new Promise((r) => setTimeout(r, 1));
      events.push(`page ${n}`);
      return page(2, n, 3);
    });
    const onStart = jest.fn(() => events.push('start'));
    const verses = await fetchChapterVerses(2, 20, signal, onStart);
    expect(events.slice(0, 2)).toEqual(['page 1', 'start']);
    expect(onStart).toHaveBeenCalledTimes(1);
    // The very same ayat, so their rows are not drawn again when the rest arrive.
    const start = (onStart.mock.calls[0] as unknown as [typeof verses])[0];
    expect(start).toHaveLength(50);
    expect(start[0]).toBe(verses[0]);
  });

  it('hands over nothing early for a surah that fits on one page', async () => {
    apiMock.mockImplementation(async (path: string) => page(67, pageOf(path), 1));
    const onStart = jest.fn();
    await fetchChapterVerses(67, 20, signal, onStart);
    expect(onStart).not.toHaveBeenCalled();
  });
});
