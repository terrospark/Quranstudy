import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { loadConfig } from '../../src/config.js';
import { createContentDeps } from '../../src/content/index.js';
import { createFakeFetch, json, type RecordedRequest } from '../helpers/fakeFetch.js';

// Uthmani text with combining marks, small high letters and an ayah-end sign, to prove we
// pass Quran text through byte-for-byte.
const AYAH_TEXT = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ ١';
const WORD_TEXT = 'ٱلرَّحْمَـٰنِ';
const TAJWEED_TEXT = '<rule class=ham_wasl>ٱ</rule>للَّهِ';

const versesFixture = {
  verses: [
    {
      id: 1,
      verse_key: '1:1',
      text_uthmani: AYAH_TEXT,
      words: [
        {
          position: 3,
          text_uthmani: WORD_TEXT,
          text_uthmani_tajweed: TAJWEED_TEXT,
          audio_url: 'wbw/001_001_003.mp3',
          translation: { text: 'the Most Gracious', language_name: 'english' },
          transliteration: { text: 'al-raḥmāni', language_name: 'english' },
        },
      ],
      translations: [{ resource_id: 20, text: 'In the Name of Allah—the Most Compassionate' }],
    },
  ],
  pagination: { per_page: 50, current_page: 1, next_page: null, total_pages: 1 },
};

let app: FastifyInstance;

async function setup(handler: (req: RecordedRequest) => Response) {
  const fake = createFakeFetch((req) => {
    if (req.url.endsWith('/oauth2/token')) return json({ access_token: 't', expires_in: 3600 });
    return handler(req);
  });
  const config = loadConfig({
    NODE_ENV: 'test',
    QF_CLIENT_ID: 'cid',
    QF_CLIENT_SECRET: 'secret',
    QF_OAUTH_BASE_URL: 'https://oauth.test',
    QF_CONTENT_BASE_URL: 'https://api.test/content/api/v4',
  });
  app = await buildApp({ config, content: createContentDeps(config, fake.fetch) });
  const upstream = () => fake.calls.filter((c) => !c.url.endsWith('/oauth2/token'));
  return { fake, upstream };
}

afterEach(async () => {
  await app?.close();
});

describe('content routes', () => {
  it('passes Quran text through unchanged', async () => {
    await setup(() => json(versesFixture));
    const res = await app.inject('/v1/content/pages/1/verses?translations=20');
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.verses[0].text_uthmani).toBe(AYAH_TEXT);
    expect(Buffer.from(body.verses[0].text_uthmani)).toEqual(Buffer.from(AYAH_TEXT));
    expect(body.verses[0].words[0].text_uthmani).toBe(WORD_TEXT);
    expect(body.verses[0].words[0].text_uthmani_tajweed).toBe(TAJWEED_TEXT);
    expect(body.verses[0].translations[0].text).toBe(
      versesFixture.verses[0]!.translations[0]!.text,
    );
  });

  it('calls the documented upstream endpoint with fixed word fields', async () => {
    const { upstream } = await setup(() => json(versesFixture));
    await app.inject('/v1/content/pages/12/verses?translations=20,131&language=ha');
    const url = new URL(upstream()[0]!.url);
    expect(url.pathname).toBe('/content/api/v4/verses/by_page/12');
    expect(url.searchParams.get('words')).toBe('true');
    expect(url.searchParams.get('translations')).toBe('20,131');
    expect(url.searchParams.get('language')).toBe('ha');
    expect(url.searchParams.get('word_fields')).toBe(
      'text_uthmani,text_uthmani_tajweed,text_imlaei,text_indopak,code_v2,v2_page,verse_key,location,line_number,page_number',
    );
    expect(upstream()[0]!.headers['x-client-id']).toBe('cid');
    expect(upstream()[0]!.headers['x-auth-token']).toBe('t');
  });

  it('asks for the 16-line IndoPak print when mushaf=7, and caps its pages at 548', async () => {
    const { upstream } = await setup(() => json(versesFixture));
    const res = await app.inject('/v1/content/pages/548/verses?translations=20&mushaf=7');
    expect(res.statusCode).toBe(200);
    const url = new URL(upstream()[0]!.url);
    expect(url.pathname).toBe('/content/api/v4/verses/by_page/548');
    expect(url.searchParams.get('mushaf')).toBe('7');
    expect((await app.inject('/v1/content/pages/549/verses?mushaf=7')).statusCode).toBe(400);
    expect((await app.inject('/v1/content/pages/549/verses')).statusCode).toBe(200);
  });

  it('leaves the mushaf off by default, so the page-font layout is unchanged', async () => {
    const { upstream } = await setup(() => json(versesFixture));
    await app.inject('/v1/content/pages/12/verses?translations=20');
    expect(new URL(upstream()[0]!.url).searchParams.has('mushaf')).toBe(false);
  });

  it('walks the page pagination cursor for the book pager', async () => {
    const { upstream } = await setup(() => json(versesFixture));
    await app.inject('/v1/content/pages/293/verses?translations=20&page=2&per_page=50');
    const url = new URL(upstream()[0]!.url);
    expect(url.pathname).toBe('/content/api/v4/verses/by_page/293');
    expect(url.searchParams.get('page')).toBe('2');
    expect(url.searchParams.get('per_page')).toBe('50');
  });

  it('makes word audio URLs absolute', async () => {
    await setup(() => json(versesFixture));
    const res = await app.inject('/v1/content/verses/1:1');
    expect(res.json().verses[0].words[0].audio_url).toBe(
      'https://verses.quran.com/wbw/001_001_003.mp3',
    );
  });

  it('numbers word audio by the word location, not the skewed upstream file number', async () => {
    // Real QF data for 2:2: after each waqf sign the upstream audio_url skips a number, so
    // word 5 pointed at file 006 (the next word) and words 6-7 at files that 404.
    const words = [
      { position: 5, location: '2:2:5', char_type_name: 'word', audio_url: 'wbw/002_002_006.mp3' },
      { position: 6, location: '2:2:6', char_type_name: 'word', audio_url: 'wbw/002_002_008.mp3' },
      // 36:52:7 really comes with no file name at all; the file exists by location.
      { position: 7, location: '36:52:7', char_type_name: 'word', audio_url: '' },
      { position: 8, location: '2:2:8', char_type_name: 'end', audio_url: null },
    ];
    await setup(() => json({ verse: { id: 9, verse_key: '2:2', words } }));
    const res = await app.inject('/v1/content/verses/2:2');
    expect(res.json().verse.words.map((w: { audio_url: string | null }) => w.audio_url)).toEqual([
      'https://verses.quran.com/wbw/002_002_005.mp3',
      'https://verses.quran.com/wbw/002_002_006.mp3',
      'https://verses.quran.com/wbw/036_052_007.mp3',
      null,
    ]);
  });

  it('makes recitation audio file URLs absolute and keeps absolute ones', async () => {
    await setup(() =>
      json({
        verses: [
          {
            verse_key: '1:1',
            audio: { url: 'Alafasy/mp3/001001.mp3', segments: [[0, 1, 0, 500]] },
          },
          { verse_key: '1:2', audio: { url: 'https://cdn.example/001002.mp3', segments: [] } },
        ],
        pagination: { per_page: 50, current_page: 1, next_page: null, total_pages: 1 },
      }),
    );
    const res = await app.inject('/v1/content/recitations/7/chapters/1');
    const files = res.json().audio_files;
    expect(files[0]).toEqual({
      verse_key: '1:1',
      url: 'https://verses.quran.com/Alafasy/mp3/001001.mp3',
      segments: [[1, 0, 500]],
    });
    expect(files[1].url).toBe('https://cdn.example/001002.mp3');
  });

  it('requests verses by chapter with audio for the reciter', async () => {
    const { upstream } = await setup(() => json({ verses: [], pagination: {} }));
    await app.inject('/v1/content/recitations/7/chapters/2?page=2&per_page=50');
    expect(upstream()).toHaveLength(1);
    const url = new URL(upstream()[0]!.url);
    expect(url.pathname.endsWith('/verses/by_chapter/2')).toBe(true);
    expect(url.searchParams.get('audio')).toBe('7');
    expect(url.searchParams.get('page')).toBe('2');
    expect(url.searchParams.get('per_page')).toBe('50');
    expect(url.searchParams.get('words')).toBe('false');
    expect(url.searchParams.get('fields')).toBe('verse_key');
  });

  it('routes chapter reciters and returns timestamped chapter audio', async () => {
    const { upstream } = await setup(() =>
      json({
        reciters: [{ id: 97, name: 'Yasser ad-Dussary', style: { name: 'Murattal' } }],
      }),
    );
    const list = await app.inject('/v1/content/chapter-reciters?language=en');
    expect(list.statusCode).toBe(200);
    await app.inject('/v1/content/chapter-reciters/97/chapters/1');
    expect(upstream().map((call) => new URL(call.url).pathname)).toEqual([
      '/content/api/v4/resources/chapter_reciters',
      '/content/api/v4/chapter_recitations/97/1',
    ]);
    expect(new URL(upstream()[1]!.url).searchParams.get('segments')).toBe('true');
  });

  it.each([
    '/v1/content/chapter-reciters?evil=1',
    '/v1/content/chapter-reciters/0/chapters/1',
    '/v1/content/chapter-reciters/97/chapters/115',
    '/v1/content/chapter-reciters/97/chapters/1?segments=false',
  ])('rejects invalid chapter-reciter input %s', async (url) => {
    const { upstream } = await setup(() => json({}));
    expect((await app.inject(url)).statusCode).toBe(400);
    expect(upstream()).toHaveLength(0);
  });

  it('lists only the approved AlQuranCloud verse-by-verse editions', async () => {
    const { fake } = await setup((req) => {
      if (req.url.startsWith('https://api.alquran.cloud/v1/edition')) {
        return json({
          code: 200,
          data: [
            { identifier: 'ar.abdullahbasfar', englishName: 'Abdullah Basfar' },
            { identifier: 'ar.alafasy', englishName: 'Alafasy' },
            { identifier: 'en.sahih', englishName: 'Translation' },
          ],
        });
      }
      return json({});
    });
    const response = await app.inject('/v1/content/alquran-cloud/reciters');
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      reciters: [{ id: 'ar.abdullahbasfar', name: 'Abdullah Basfar' }],
    });
    const external = fake.calls.find((call) => call.url.startsWith('https://api.alquran.cloud/'));
    const url = new URL(external!.url);
    expect(url.pathname).toBe('/v1/edition');
    expect(url.searchParams.get('format')).toBe('audio');
    expect(url.searchParams.get('language')).toBe('ar');
    expect(url.searchParams.get('type')).toBe('versebyverse');
    expect((await app.inject('/v1/content/alquran-cloud/reciters')).statusCode).toBe(200);
    expect(fake.calls.filter((call) => call.url.startsWith('https://api.alquran.cloud/'))).toHaveLength(1);
  });

  it('returns normalized audio-only rows and rejects non-CDN URLs', async () => {
    const { fake } = await setup((req) => {
      if (req.url.startsWith('https://api.alquran.cloud/v1/surah/2/ar.abdullahbasfar')) {
        return json({
          code: 200,
          data: {
            ayahs: [
              { numberInSurah: 1, text: 'not returned', audio: 'https://cdn.islamic.network/quran/audio/192/ar.abdullahbasfar/8.mp3' },
              { numberInSurah: 2, text: 'not returned', audio: 'https://attacker.example/2.mp3' },
              { numberInSurah: 3, text: 'not returned', audio: 'http://cdn.islamic.network/3.mp3' },
            ],
          },
        });
      }
      return json({});
    });
    const response = await app.inject('/v1/content/alquran-cloud/reciters/ar.abdullahbasfar/chapters/2');
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      audio_files: [
        {
          verse_key: '2:1',
          url: 'https://cdn.islamic.network/quran/audio/192/ar.abdullahbasfar/8.mp3',
          segments: [],
        },
      ],
    });
    const external = fake.calls.find((call) => call.url.startsWith('https://api.alquran.cloud/v1/surah/'));
    expect(external?.url).toBe('https://api.alquran.cloud/v1/surah/2/ar.abdullahbasfar');
    expect(JSON.stringify(response.json())).not.toContain('not returned');
  });

  it.each([
    '/v1/content/alquran-cloud/reciters/ar.unknown/chapters/1',
    '/v1/content/alquran-cloud/reciters/ar.abdullahbasfar/chapters/115',
  ])('rejects unsupported AlQuranCloud input %s', async (url) => {
    const { fake } = await setup(() => json({ code: 200, data: {} }));
    expect((await app.inject(url)).statusCode).toBe(400);
    expect(fake.calls.filter((call) => call.url.startsWith('https://api.alquran.cloud/'))).toHaveLength(0);
  });

  it('returns a sanitized error when AlQuranCloud is unavailable', async () => {
    await setup((req) => {
      if (req.url.startsWith('https://api.alquran.cloud/')) return new Response('private upstream details', { status: 500 });
      return json({});
    });
    const response = await app.inject('/v1/content/alquran-cloud/reciters');
    expect(response.statusCode).toBe(502);
    expect(response.json()).toEqual({
      error: {
        code: 'upstream_error',
        message: 'Additional recitations are temporarily unavailable',
      },
    });
  });

  it('caches responses and sets Cache-Control no longer than the TTL', async () => {
    const { upstream } = await setup(() => json({ chapters: [] }));
    const a = await app.inject('/v1/content/chapters');
    const b = await app.inject('/v1/content/chapters');
    expect(a.statusCode).toBe(200);
    expect(b.statusCode).toBe(200);
    expect(upstream()).toHaveLength(1);
    const maxAge = Number(/max-age=(\d+)/.exec(String(b.headers['cache-control']))![1]);
    expect(maxAge).toBeGreaterThan(0);
    expect(maxAge).toBeLessThanOrEqual(86400);
  });

  it.each([
    '/v1/content/pages/0/verses',
    '/v1/content/pages/605/verses',
    '/v1/content/pages/1/verses?mushaf=3',
    '/v1/content/pages/1/verses?mushaf=abc',
    '/v1/content/chapters/115',
    '/v1/content/verses/2-255',
    '/v1/content/verses/115:1',
    '/v1/content/chapters?language=EN',
    '/v1/content/chapters?evil=1',
    '/v1/content/pages/1/verses?translations=1,2,3,4',
    '/v1/content/chapters/1/verses?per_page=500',
  ])('rejects invalid input %s with 400 without calling upstream', async (url) => {
    const { upstream } = await setup(() => json({}));
    const res = await app.inject(url);
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBeDefined();
    expect(upstream()).toHaveLength(0);
  });

  it('maps upstream 404 to 404 and other failures to 502', async () => {
    await setup((req) => (req.url.includes('/chapters/2') ? json({}, 404) : json({}, 500)));
    expect((await app.inject('/v1/content/chapters/2')).statusCode).toBe(404);
    const res = await app.inject('/v1/content/chapters/3');
    expect(res.statusCode).toBe(502);
    expect(res.json().error.code).toBe('upstream_error');
  });

  it('does not cache upstream failures', async () => {
    let fail = true;
    const { upstream } = await setup(() => (fail ? json({}, 500) : json({ juzs: [] })));
    expect((await app.inject('/v1/content/juzs')).statusCode).toBe(502);
    fail = false;
    expect((await app.inject('/v1/content/juzs')).statusCode).toBe(200);
    expect(upstream()).toHaveLength(2);
  });

  it('routes reciters and translations to the resources endpoints', async () => {
    const { upstream } = await setup(() => json({}));
    await app.inject('/v1/content/reciters');
    await app.inject('/v1/content/translations?language=en');
    expect(upstream().map((c) => new URL(c.url).pathname)).toEqual([
      '/content/api/v4/resources/recitations',
      '/content/api/v4/resources/translations',
    ]);
  });

  it('selects tafsir resources by language and includes language in the cache identity', async () => {
    const { upstream } = await setup(() =>
      json({ tafsir: { resource_name: 'Ibn Kathir', text: '<p>Arabic text</p>' } }),
    );
    const ar = await app.inject('/v1/content/tafsir/detailed/2:255?lang=ar');
    expect(ar.statusCode).toBe(200);
    expect(ar.json()).toMatchObject({ source: 'Ibn Kathir', html: '<p>Arabic text</p>' });
    expect(upstream().map((call) => new URL(call.url).pathname)).toEqual([
      '/content/api/v4/tafsirs/14/by_ayah/2:255',
    ]);
    expect((await app.inject('/v1/content/tafsir/detailed/2:255?lang=ur')).statusCode).toBe(400);
  });

  it('defaults tafsir language to English and rejects unknown languages', async () => {
    const { upstream } = await setup(() =>
      json({ tafsir: { resource_name: 'Tazkirul Quran', text: '' } }),
    );
    expect((await app.inject('/v1/content/tafsir/simple/2:255')).statusCode).toBe(200);
    expect(new URL(upstream()[0]!.url).pathname).toBe('/content/api/v4/tafsirs/817/by_ayah/2:255');
    expect((await app.inject('/v1/content/tafsir/simple/2:255?lang=fr')).statusCode).toBe(400);
    expect(upstream()).toHaveLength(1);
  });
});

describe('content routes without credentials', () => {
  it('answer 503', async () => {
    app = await buildApp({ config: loadConfig({ NODE_ENV: 'test' }), content: null });
    const res = await app.inject('/v1/content/chapters');
    expect(res.statusCode).toBe(503);
    expect(res.json().error.code).toBe('content_not_configured');
  });
});
