import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PgSyncStore } from '../../../src/qf/sync/store.js';
import { createTestDb, TEST_DATABASE_URL } from '../../helpers/testDb.js';

type TestDb = Awaited<ReturnType<typeof createTestDb>>;

describe.skipIf(!TEST_DATABASE_URL)('PgSyncStore', () => {
  let t: TestDb;
  let store: PgSyncStore;
  beforeAll(async () => {
    t = await createTestDb();
    store = new PgSyncStore(t.db);
  });
  afterAll(async () => t?.drop());

  const at = new Date('2026-12-25T00:00:00Z');
  const block = (resource: string, n: number, text: string) => ({
    resource,
    block: n,
    body: Buffer.from(text),
  });

  it('gives the turn to one process at a time, and takes it back after a crash', async () => {
    expect(await store.claim('a', at)).toBe(true);
    expect(await store.claim('a', at)).toBe(false);
    expect(await store.claim('a', new Date(at.getTime() + 16 * 60_000))).toBe(true);
    await store.fail('a', at);
    expect(await store.claim('a', at)).toBe(true);
  });

  it('saves blocks and token together, and drops what is no longer asked for', async () => {
    const keep = ['x:1', 'y:1'];
    await store.save('a', {
      keep,
      clear: keep,
      blocks: [block('x:1', 1, 'x1'), block('x:1', 2, 'x2'), block('y:1', 1, 'y1')],
      token: 'one',
      at,
    });
    await store.save('a', {
      keep,
      clear: [],
      blocks: [block('x:1', 2, 'x2 new')],
      token: 'two',
      at,
    });
    const text = async (r?: string) =>
      (await store.blocks(r)).map((b) => `${b.resource}/${b.block} ${b.body.toString()}`).sort();
    expect(await text()).toEqual(['x:1/1 x1', 'x:1/2 x2 new', 'y:1/1 y1']);
    expect(await store.state('a')).toEqual({
      token: 'two',
      lastSuccessAt: at,
      refused: false,
      unreachableAt: null,
    });

    await store.save('b', { keep: ['x:1'], clear: [], blocks: [], token: 'three', at });
    expect(await text()).toEqual(['x:1/1 x1', 'x:1/2 x2 new']);
    expect((await store.state('a')).token).toBeNull();
  });

  it('remembers a refusal until the next success', async () => {
    await store.fail('b', null);
    await store.fail('b', at);
    expect(await store.state('b')).toMatchObject({ refused: true, unreachableAt: at });
    await store.save('b', { keep: ['x:1'], clear: [], blocks: [], token: 'four', at });
    expect(await store.state('b')).toMatchObject({ refused: false, unreachableAt: null });
  });
});
