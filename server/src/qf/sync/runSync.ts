import { promisify } from 'node:util';
import { gunzip, gzip } from 'node:zlib';
import {
  blockOfRow,
  keptRow,
  refName,
  resourcesFilter,
  rowType,
  toBlocks,
  type Block,
  type ResourceRef,
} from './resources.js';
import type { StoredBlock, SyncStore } from './store.js';
import { SyncError, type Mutation, type QfSyncClient, type SyncPage } from './syncClient.js';

const zip = promisify(gzip);
const unzip = promisify(gunzip);

export const packBlock = async (block: Block): Promise<Buffer> => zip(JSON.stringify(block));
export const unpackBlock = async (body: Buffer): Promise<Block> =>
  JSON.parse((await unzip(body)).toString('utf8')) as Block;

/** What to do to one resource, worked out from the list of changes. */
interface Work {
  snapshotUrl: string | null;
  deleted: boolean;
  rows: Mutation[];
}

/** More pages than any real list of changes; stops a server that never says "that was the last". */
const MOST_PAGES = 2000;

async function collect(client: QfSyncClient, filter: string, token: string | null) {
  const mutations: Mutation[] = [];
  let page: SyncPage = await client.firstPage(filter, token);
  for (let n = 1; ; n += 1) {
    mutations.push(...page.mutations);
    if (!page.nextPageUrl) break;
    if (n >= MOST_PAGES) throw new SyncError('rejected', 'the list of changes does not end');
    page = await client.nextPage(page.nextPageUrl);
  }
  if (!page.nextSyncToken) throw new SyncError('rejected', 'no token at the end of the changes');
  return {
    mutations: mutations.sort((a, b) => a.sequence - b.sequence),
    token: page.nextSyncToken,
  };
}

function plan(mutations: readonly Mutation[], wanted: ReadonlySet<string>): Map<string, Work> {
  const work = new Map<string, Work>();
  for (const m of mutations) {
    const name = refName({ group: m.resource_group, id: m.resource_id });
    if (!wanted.has(name)) continue;
    const held = work.get(name) ?? { snapshotUrl: null, deleted: false, rows: [] };
    work.set(name, held);
    if (m.type === 'RESOURCE_CREATE' || m.type === 'RESOURCE_INVALIDATE') {
      if (!m.snapshot_url) throw new SyncError('rejected', `${m.type} without a snapshot`);
      Object.assign(held, { snapshotUrl: m.snapshot_url, deleted: false, rows: [] });
    } else if (m.type === 'RESOURCE_DELETE') {
      Object.assign(held, { snapshotUrl: null, deleted: true, rows: [] });
    } else if (m.type.startsWith('ROW_')) {
      if (m.type !== 'ROW_DELETE' && !m.data)
        throw new SyncError('rejected', `${m.type} without data`);
      // A snapshot is always the resource as it is now, so it already has any change listed here.
      if (!held.snapshotUrl) held.rows.push(m);
    }
    // RESOURCE_UPDATE only says the resource is still current.
  }
  return work;
}

/** Applies row changes to a resource's blocks and returns the numbers of the blocks they touched. */
export function applyRows(
  group: string,
  blocks: Map<number, Block>,
  rows: readonly Mutation[],
): Set<number> {
  const touched = new Set<number>();
  for (const m of rows) {
    const type = rowType(group, m.record_type);
    const data = m.data ?? {};
    const kept = m.type === 'ROW_DELETE' ? null : keptRow(group, type, data);
    const at = kept && blockOfRow(type, kept);
    if (kept && (at === null || kept.id === null || kept.text === null)) {
      throw new SyncError('rejected', `a changed ${type} of ${group} is incomplete`);
    }
    const key = kept ? String(kept.id) : m.record_key;
    let placed = false;
    for (const [n, block] of blocks) {
      const i = block[type]?.findIndex((r) => String(r.id) === key) ?? -1;
      if (i < 0) continue;
      touched.add(n);
      // A field left out is not a field emptied: storing it would lose what is held.
      const old = block[type]![i]!;
      if (kept && Object.keys(kept).some((f) => !(f in data) && old[f] !== null)) {
        throw new SyncError('rejected', `a changed ${type} of ${group} is incomplete`);
      }
      if (kept && n === at) {
        block[type]![i] = kept;
        placed = true;
      } else block[type]!.splice(i, 1);
    }
    if (!kept || at === null || placed) continue;
    let block = blocks.get(at);
    if (!block) blocks.set(at, (block = {}));
    (block[type] ??= []).push(kept);
    touched.add(at);
  }
  return touched;
}

export type SyncResult =
  { status: 'busy' } | { status: 'done'; changed: string[] } | { status: 'failed'; error: unknown };

export interface RunSyncOptions {
  client: QfSyncClient;
  store: SyncStore;
  resources: readonly ResourceRef[];
  now?: () => Date;
}

/**
 * Brings the copy up to date: reads the changes since last time (or everything, the first time),
 * fetches what they point to, then saves it all in one go together with the place to go on from.
 */
export async function runSync(opts: RunSyncOptions): Promise<SyncResult> {
  const { client, store, resources } = opts;
  const now = opts.now ?? (() => new Date());
  const filter = resourcesFilter(resources);
  if (!(await store.claim(filter, now()))) return { status: 'busy' };
  try {
    const { token } = await store.state(filter);
    // The copy is dated from before the first question, not after the last answer.
    const at = now();
    let full = token === null;
    let changes;
    try {
      changes = await collect(client, filter, token);
    } catch (err) {
      if (full || !(err instanceof SyncError) || err.kind !== 'restart') throw err;
      full = true;
      changes = await collect(client, filter, null);
    }

    const names = new Set(resources.map(refName));
    const work = plan(changes.mutations, names);
    const missing = full ? [...names].filter((name) => !work.get(name)?.snapshotUrl) : [];
    if (missing.length > 0) {
      throw new SyncError('rejected', `the full copy lacks ${missing.join(', ')}`);
    }

    const clear: string[] = [];
    const blocks: StoredBlock[] = [];
    // One resource at a time: the largest is 35 MB of JSON before it is cut down.
    for (const [name, todo] of work) {
      const group = name.slice(0, name.lastIndexOf(':'));
      if (todo.deleted) {
        clear.push(name);
      } else if (todo.snapshotUrl) {
        const cut = toBlocks(group, await client.snapshot(todo.snapshotUrl));
        if (cut.size === 0) throw new SyncError('rejected', `the copy of ${name} is empty`);
        clear.push(name);
        for (const [block, rows] of cut) {
          blocks.push({ resource: name, block, body: await packBlock(rows) });
        }
      } else if (todo.rows.length > 0) {
        const held = new Map<number, Block>();
        for (const b of await store.blocks(name)) held.set(b.block, await unpackBlock(b.body));
        for (const n of applyRows(group, held, todo.rows)) {
          blocks.push({ resource: name, block: n, body: await packBlock(held.get(n)!) });
        }
      }
    }
    await store.save(filter, { keep: [...names], clear, blocks, token: changes.token, at });
    return {
      status: 'done',
      changed: [...new Set([...clear, ...blocks.map((b) => b.resource)])],
    };
  } catch (error) {
    // A fault of our own (the database, a bug) says nothing about Quran Foundation, but the copy
    // must not outlive 7 days on it either: only "unreachable" keeps an old copy in use.
    const unreachable = error instanceof SyncError && error.kind === 'unreachable';
    await store.fail(filter, unreachable ? now() : null).catch(() => undefined);
    return { status: 'failed', error };
  }
}
