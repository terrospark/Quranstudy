import { api } from '../client';
import { recitationQuery } from '../recitationQuery';

jest.mock('../client', () => ({ api: jest.fn() }));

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
});
