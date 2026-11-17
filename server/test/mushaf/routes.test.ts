import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { loadConfig } from '../../src/config.js';

let app: FastifyInstance | undefined;
let dataDir: string | undefined;

async function setup() {
  dataDir = await mkdtemp(join(tmpdir(), 'mushaf-'));
  await mkdir(join(dataDir, 'pages'));
  await mkdir(join(dataDir, 'geometry'));
  await writeFile(join(dataDir, 'pages', '001.jpg'), Buffer.from([0xff, 0xd8, 0xff]));
  app = await buildApp({ config: loadConfig({ NODE_ENV: 'test' }), mushafDataDir: dataDir });
}

afterEach(async () => {
  await app?.close();
  app = undefined;
  if (dataDir) await rm(dataDir, { recursive: true, force: true });
  dataDir = undefined;
});

describe('Mushaf image route', () => {
  it('serves a valid page with long-lived cache headers', async () => {
    await setup();
    const res = await app!.inject('/mushaf/pages/1.jpg');
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('image/jpeg');
    expect(res.headers['cache-control']).toContain('31536000');
    expect(res.rawPayload).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
  });

  it.each([
    '/mushaf/pages/0.jpg',
    '/mushaf/pages/605.jpg',
    '/mushaf/pages/no.jpg',
    '/mushaf/pages/%2e%2e.jpg',
    '/mushaf/pages/../001.jpg',
  ])(
    'returns 404 for invalid page path %s',
    async (path) => {
      await setup();
      expect((await app!.inject(path)).statusCode).toBe(404);
    },
  );
});
