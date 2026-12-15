import { api } from '../client';
import { useDownloads } from '../../audio/downloads/store';
import { refKey } from '../../audio/downloads/manifest';
import { recitationQuery } from '../recitationQuery';

jest.mock('../client', () => ({ api: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('recitationQuery', () => {
  beforeEach(() => jest.mocked(api).mockReset());

  it('fetches and parses one timestamped chapter file for a chapter reciter', async () => {
    jest.mocked(api).mockResolvedValue({
      audio_file: {
        audio_url: 'https://audio.example/surah-2.mp3',
        timestamps: [{ verse_key: '2:1', timestamp_from: 100, timestamp_to: 1200, segments: [[1, 200, 500]] }],
      },
    });
    const query = recitationQuery(97, 2, 'chapter');
    const result = await query.queryFn({ signal: undefined } as Parameters<typeof query.queryFn>[0]);

    expect(api).toHaveBeenCalledWith('/v1/content/chapter-reciters/97/chapters/2', { signal: undefined });
    expect(result).toEqual([
      {
        verseKey: '2:1',
        url: 'https://audio.example/surah-2.mp3',
        startMs: 100,
        endMs: 1200,
        segments: [{ position: 1, startMs: 200, endMs: 500 }],
      },
    ]);
  });

  it('loads mp3quran.net whole-surah audio with its ayah timings through the app server', async () => {
    jest.mocked(api).mockResolvedValue({
      audio_file: {
        audio_url: 'https://server.mp3quran.net/ajm/002.mp3',
        timestamps: [{ verse_key: '2:1', timestamp_from: 4000, timestamp_to: 9000 }],
      },
    });
    const query = recitationQuery(5, 2, 'chapter', 'mp3quran');
    const result = await query.queryFn({ signal: undefined } as Parameters<typeof query.queryFn>[0]);

    expect(query.queryKey).toEqual(['chapter-recitation', 'mp3quran', '5', 2]);
    expect(api).toHaveBeenCalledWith('/v1/content/mp3quran/reciters/5/chapters/2', { signal: undefined });
    expect(result).toEqual([
      expect.objectContaining({ verseKey: '2:1', url: 'https://server.mp3quran.net/ajm/002.mp3', startMs: 4000, endMs: 9000 }),
    ]);
  });

  it('keeps the existing paginated ayah-recitation endpoint as the default kind', async () => {
    jest.mocked(api).mockResolvedValue({
      audio_files: [{ verse_key: '2:1', url: 'https://audio.example/ayah.mp3', segments: [] }],
      pagination: { current_page: 1, next_page: null, total_pages: 1 },
    });
    const query = recitationQuery(7, 2);
    const result = await query.queryFn({ signal: undefined } as Parameters<typeof query.queryFn>[0]);

    expect(api).toHaveBeenCalledWith('/v1/content/recitations/7/chapters/2?page=1&per_page=50', {
      signal: undefined,
    });
    expect(result[0]).toMatchObject({ verseKey: '2:1', url: 'https://audio.example/ayah.mp3' });
    expect(result[0]?.startMs).toBeUndefined();
  });

  it('loads allowlisted AlQuranCloud ayah audio through the app server', async () => {
    jest.mocked(api).mockResolvedValue({
      audio_files: [{ verse_key: '1:1', url: 'https://cdn.islamic.network/1.mp3', segments: [] }],
    });
    const query = recitationQuery('ar.abdullahbasfar', 1, 'ayah', 'alquranCloud');
    const result = await query.queryFn({ signal: undefined } as Parameters<typeof query.queryFn>[0]);

    expect(api).toHaveBeenCalledWith(
      '/v1/content/alquran-cloud/reciters/ar.abdullahbasfar/chapters/1',
      { signal: undefined },
    );
    expect(query.queryKey).toEqual(['recitation', 'alquranCloud', 'ar.abdullahbasfar', 1]);
    expect(result).toEqual([
      { verseKey: '1:1', url: 'https://cdn.islamic.network/1.mp3', segments: [] },
    ]);
  });

  describe('a surah longer than one page', () => {
    const file = (n: number) => ({ verse_key: `2:${n}`, url: `https://audio.example/${n}.mp3`, segments: [] });
    const pageOf = (path: string) => Number(/[?&]page=(\d+)/.exec(path)?.[1]);

    it('asks for the remaining pages together once page 1 says how many there are', async () => {
      const waiting = new Map<number, (body: unknown) => void>();
      jest.mocked(api).mockImplementation((path: string) => {
        const page = pageOf(path);
        if (page === 1) {
          return Promise.resolve({ audio_files: [file(1)], pagination: { current_page: 1, next_page: 2, total_pages: 3 } });
        }
        return new Promise((resolve) => waiting.set(page, resolve));
      });
      const query = recitationQuery(7, 2);
      const result = query.queryFn({ signal: undefined } as Parameters<typeof query.queryFn>[0]);
      await Promise.resolve();
      await Promise.resolve();

      // Both asked for before either has answered.
      expect([...waiting.keys()].sort()).toEqual([2, 3]);
      // Answered out of order; the ayat still come back in order.
      waiting.get(3)?.({ audio_files: [file(3)], pagination: { current_page: 3, next_page: null, total_pages: 3 } });
      waiting.get(2)?.({ audio_files: [file(2)], pagination: { current_page: 2, next_page: 3, total_pages: 3 } });
      expect((await result).map((a) => a.verseKey)).toEqual(['2:1', '2:2', '2:3']);
      expect(api).toHaveBeenCalledTimes(3);
    });

    it('follows next_page one page at a time when the total is not given', async () => {
      jest.mocked(api).mockImplementation(async (path: string) => {
        const page = pageOf(path);
        return { audio_files: [file(page)], pagination: { current_page: page, next_page: page < 3 ? page + 1 : null } };
      });
      const query = recitationQuery(7, 2);
      const result = await query.queryFn({ signal: undefined } as Parameters<typeof query.queryFn>[0]);

      expect(result.map((a) => a.verseKey)).toEqual(['2:1', '2:2', '2:3']);
      expect(api).toHaveBeenCalledTimes(3);
    });

    it('fails as a whole when one page fails', async () => {
      jest.mocked(api).mockImplementation(async (path: string) => {
        const page = pageOf(path);
        if (page === 2) throw new Error('page 2 down');
        return { audio_files: [file(page)], pagination: { current_page: page, next_page: page < 3 ? page + 1 : null, total_pages: 3 } };
      });
      const query = recitationQuery(7, 2);
      await expect(query.queryFn({ signal: undefined } as Parameters<typeof query.queryFn>[0])).rejects.toThrow('page 2 down');
    });
  });

  describe('downloaded surahs', () => {
    const ref = { source: 'mp3quran' as const, id: 5, kind: 'chapter' as const };
    const list = [{ verseKey: '2:1', url: 'https://server.mp3quran.net/ajm/002.mp3', segments: [], startMs: 0, endMs: 900 }];
    const saved = (syncedAt: number) =>
      useDownloads.setState({
        manifests: { [refKey(ref)]: { ref, surahs: { 2: { chapter: 2, list, files: [list[0].url], bytes: 9, syncedAt } } } },
      });
    afterEach(() => useDownloads.setState({ manifests: {} }));

    it('plays a downloaded surah from its saved ayah list without asking the server', async () => {
      saved(Date.now());
      const query = recitationQuery(5, 2, 'chapter', 'mp3quran');
      await expect(query.queryFn({ signal: undefined } as Parameters<typeof query.queryFn>[0])).resolves.toEqual(list);
      expect(api).not.toHaveBeenCalled();
    });

    it('checks the saved list again on every use, so a cached copy cannot outlive 7 days', () => {
      saved(Date.now());
      const query = recitationQuery(5, 2, 'chapter', 'mp3quran');
      const staleTime = query.staleTime as (q: { state: { data: unknown } }) => number;
      expect(staleTime({ state: { data: list } })).toBe(0);
      expect(staleTime({ state: { data: [{ ...list[0], url: 'https://elsewhere/002.mp3' }] } })).toBe(Infinity);
      expect(staleTime({ state: { data: undefined } })).toBe(Infinity);
    });

    it('asks the server again once the saved list is more than 7 days old', async () => {
      saved(Date.now() - 8 * 24 * 60 * 60 * 1000);
      jest.mocked(api).mockResolvedValue({ audio_file: { audio_url: list[0].url, timestamps: [] } });
      const query = recitationQuery(5, 2, 'chapter', 'mp3quran');
      await query.queryFn({ signal: undefined } as Parameters<typeof query.queryFn>[0]);
      expect(api).toHaveBeenCalled();
    });
  });
});
