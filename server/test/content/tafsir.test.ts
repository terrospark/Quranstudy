import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { loadConfig } from '../../src/config.js';
import { createContentDeps } from '../../src/content/index.js';
import { createFakeFetch, json, type RecordedRequest } from '../helpers/fakeFetch.js';

const tafsirFixture = (id: number, verses: string[], text: string) => ({
  tafsir: {
    verses: Object.fromEntries(verses.map((k, i) => [k, { id: i + 1 }])),
    resource_id: id,
    resource_name:
      id === 817 ? 'Tazkirul Quran' : id === 168 ? "Ma'arif al-Qur'an" : 'Ibn Kathir (Abridged)',
    language_id: 38,
    slug: 'x',
    translated_name: { name: 'x', language_name: 'english' },
    text,
  },
});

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

describe('GET /v1/content/tafsir/:level/:verseKey', () => {
  it.each([
    ['simple', 817],
    ['moderate', 168],
    ['detailed', 169],
  ])('maps %s to tafsir %i', async (level, id) => {
    const { upstream } = await setup(() => json(tafsirFixture(id, ['2:3'], '<p>x</p>')));
    const res = await app.inject(`/v1/content/tafsir/${level}/2:3`);
    expect(res.statusCode).toBe(200);
    expect(new URL(upstream()[0]!.url).pathname).toBe(`/content/api/v4/tafsirs/${id}/by_ayah/2:3`);
    expect(res.json()).toMatchObject({ level, resourceId: id, verseKey: '2:3', covers: ['2:3'] });
  });

  it('returns the source, the sorted ayahs covered and sanitised HTML', async () => {
    await setup(() =>
      json(
        tafsirFixture(
          817,
          ['2:10', '2:2', '2:5', '2:3', '2:4'],
          '<p lang="en" onclick="x()">Guidance<script>alert(1)</script> <a href="javascript:x">here</a></p>',
        ),
      ),
    );
    const res = await app.inject('/v1/content/tafsir/simple/2:3');
    expect(res.json()).toEqual({
      level: 'simple',
      resourceId: 817,
      source: 'Tazkirul Quran',
      verseKey: '2:3',
      covers: ['2:2', '2:3', '2:4', '2:5', '2:10'],
      html: '<p>Guidance here</p>',
    });
    expect(res.headers['cache-control']).toMatch(/max-age=\d+/);
  });

  it('caches by level and ayah', async () => {
    const { upstream } = await setup(() => json(tafsirFixture(168, ['2:3'], '<p>x</p>')));
    await app.inject('/v1/content/tafsir/moderate/2:3');
    await app.inject('/v1/content/tafsir/moderate/2:3');
    expect(upstream()).toHaveLength(1);
  });

  it('includes the asked ayah when the upstream lists no verses', async () => {
    await setup(() => json({ tafsir: { resource_name: 'Ibn Kathir (Abridged)', text: '' } }));
    const res = await app.inject('/v1/content/tafsir/detailed/1:1');
    expect(res.json()).toMatchObject({ covers: ['1:1'], html: '' });
  });

  it.each([
    '/v1/content/tafsir/easy/2:3',
    '/v1/content/tafsir/simple/2-3',
    '/v1/content/tafsir/simple/2:3?x=1',
  ])('rejects %s with 400', async (url) => {
    const { upstream } = await setup(() => json({}));
    expect((await app.inject(url)).statusCode).toBe(400);
    expect(upstream()).toHaveLength(0);
  });

  it('reports an upstream failure as 502', async () => {
    await setup(() => json({}, 500));
    const res = await app.inject('/v1/content/tafsir/simple/2:3');
    expect(res.statusCode).toBe(502);
    expect(res.json().error.code).toBe('upstream_error');
  });
});
