import * as Network from 'expo-network';
import { AppState } from 'react-native';

import { fetchRecitation } from '../../api/recitationQuery';
import { pruneAhead } from '../aheadFiles';
import { fileNameForUrl } from '../fileName';
import { downloadFiles } from './files';
import { filesOf, needsFatihah, needsRefresh, refKey, sameRef, type DownloadRef } from './manifest';
import { useDownloads, type Job } from './store';

const IN_FLIGHT = 3;
const CHAPTERS = 114;

const sameJob = (a: Job, b: Job) => a.chapter === b.chapter && sameRef(a.ref, b.ref);

/** On the phone and not due a refresh, so there is nothing to fetch. */
function upToDate(ref: DownloadRef, chapter: number, now: number): boolean {
  const s = useDownloads.getState().manifests[refKey(ref)]?.surahs[chapter];
  return !!s && !needsRefresh(s, now);
}

function enqueue(jobs: Job[], now = Date.now()): void {
  useDownloads.setState((s) => {
    const pending = [...s.pending];
    const failed = { ...s.failed };
    for (const job of jobs) {
      if (upToDate(job.ref, job.chapter, now) || pending.some((p) => sameJob(p, job))) continue;
      pending.push(job);
      const key = refKey(job.ref);
      if (failed[key]) failed[key] = failed[key].filter((c) => c !== job.chapter);
    }
    return { pending, failed };
  });
}

/** Queues one surah (Al-Fatihah first when the reciter's basmala lives there) and starts the queue. */
export function downloadSurah(ref: DownloadRef, chapter: number): Promise<void> {
  const jobs: Job[] = needsFatihah(ref) && chapter !== 1 ? [{ ref, chapter: 1 }] : [];
  enqueue([...jobs, { ref, chapter }]);
  return runQueue();
}

/** Queues every surah of a reciter that is not already on the phone, in mushaf order. */
export function downloadAll(ref: DownloadRef): Promise<void> {
  enqueue(Array.from({ length: CHAPTERS }, (_, i) => ({ ref, chapter: i + 1 })));
  return runQueue();
}

/** Stops a reciter's downloads, the file coming down now included. */
export function cancelDownloads(ref: DownloadRef): void {
  useDownloads.setState((s) => ({ pending: s.pending.filter((j) => !sameRef(j.ref, ref)) }));
}

/** The Learner's mobile data switch; turning it on starts anything waiting for Wi-Fi. */
export function allowMobileData(allow: boolean): void {
  useDownloads.getState().setAllowCellular(allow);
  if (allow) void runQueue();
}

/** Refetches the ayah lists of downloaded surahs over 3 days old, so they never pass 7. */
export function refreshStale(now = Date.now()): Promise<void> {
  const jobs: Job[] = [];
  for (const m of Object.values(useDownloads.getState().manifests)) {
    for (const s of Object.values(m.surahs)) if (needsRefresh(s, now)) jobs.push({ ref: m.ref, chapter: s.chapter });
  }
  if (jobs.length) enqueue(jobs, now);
  return runQueue();
}

/** A job that cannot go on now (no file system, or waiting for Wi-Fi) and stays queued. */
class Stopped extends Error {}
/** The Learner dropped the job while it ran. */
class Cancelled extends Error {}

type Connection = 'wifi' | 'cellular' | 'offline';
/** Only Wi-Fi and Ethernet count as free to download on; a VPN or an unknown link may be mobile data. */
async function connection(): Promise<Connection> {
  try {
    const n = await Network.getNetworkStateAsync();
    if (!n.isConnected || n.isInternetReachable === false) return 'offline';
    const free = n.type === Network.NetworkStateType.WIFI || n.type === Network.NetworkStateType.ETHERNET;
    return free ? 'wifi' : 'cellular';
  } catch {
    return 'cellular';
  }
}

/** Runs work over items, size at a time; after the first error no new item starts, and that error is thrown once the rest settle. */
async function pool<T>(items: T[], size: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  let error: unknown = null;
  const lane = async () => {
    while (error === null && next < items.length) {
      try {
        await work(items[next++]);
      } catch (e) {
        error ??= e;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, lane));
  if (error !== null) throw error;
}

async function runJob(job: Job, link: Connection): Promise<void> {
  const files = downloadFiles();
  if (!files) throw new Stopped();
  const { ref, chapter } = job;
  const key = refKey(ref);
  const mustWait = link === 'cellular' && !useDownloads.getState().allowCellular;
  // A surah not yet on the phone needs its files, so it waits for Wi-Fi before even its list is fetched.
  if (mustWait && !useDownloads.getState().manifests[key]?.surahs[chapter]) throw new Stopped();
  const list = await fetchRecitation(ref.id, chapter, ref.kind, ref.source);
  const urls = filesOf(list);
  if (list.length === 0 || urls.length === 0) throw new Error('No ayat for this surah');
  const name = (u: string) => fileNameForUrl(u);
  const missing = urls.filter((u) => files.size(key, name(u)) <= 0);
  // A refresh whose files are all here only needs the list, which is small enough for mobile data.
  if (missing.length && mustWait) throw new Stopped();

  let done = urls.length - missing.length;
  const fresh: string[] = [];
  const stillWanted = () => useDownloads.getState().pending.some((p) => sameJob(p, job));
  const stop = new AbortController();
  const unsubscribe = useDownloads.subscribe((s, before) => {
    if (s.pending !== before.pending && !stillWanted()) stop.abort();
  });
  // Files on their way: bytes so far and the size the server gave (0 when it didn't say).
  const coming = new Map<string, { written: number; total: number }>();
  let doneBytes = urls.filter((u) => !missing.includes(u)).reduce((sum, u) => sum + files.size(key, name(u)), 0);
  let shown = -1;
  const progress = (force = false) => {
    if (stop.signal.aborted) return;
    let partial = 0;
    let bytes = doneBytes;
    let sized = doneBytes;
    let allSized = true;
    for (const c of coming.values()) {
      partial += c.total > 0 ? Math.min(1, c.written / c.total) : 0;
      bytes += c.written;
      sized += c.total;
      if (c.total <= 0) allSized = false;
    }
    // The whole size is only known once every file still to come has said how big it is.
    const bytesTotal = allSized && done + coming.size === urls.length ? sized : 0;
    const fraction = urls.length ? Math.min(1, (done + partial) / urls.length) : 0;
    // The native side reports ten times a second; the panel only needs a new tenth of a percent.
    const step = Math.floor(fraction * 1000);
    if (!force && step === shown) return;
    shown = step;
    useDownloads.setState({ active: { key, chapter, done, total: urls.length, fraction, bytes, bytesTotal } });
  };
  progress(true);
  try {
    await pool(missing, IN_FLIGHT, async (url) => {
      if (!stillWanted()) throw new Cancelled();
      coming.set(url, { written: 0, total: 0 });
      const size = await files.download(url, key, name(url), stop.signal, (written, total) => {
        coming.set(url, { written, total });
        progress();
      });
      coming.delete(url);
      fresh.push(url);
      doneBytes += size;
      done += 1;
      progress(true);
    });
    if (!stillWanted()) throw new Cancelled();
  } catch (e) {
    stop.abort();
    if (e instanceof Cancelled || !stillWanted()) {
      // Take back what this surah brought that nothing on the phone plays.
      const used = new Set(Object.values(useDownloads.getState().manifests[key]?.surahs ?? {}).flatMap((s) => s.files));
      for (const url of fresh) if (!used.has(url)) files.remove(key, name(url));
      throw new Cancelled();
    }
    throw e;
  } finally {
    unsubscribe();
    useDownloads.setState({ active: null });
  }

  // Only a surah with every file on the phone is recorded as downloaded.
  if (!urls.every((u) => files.size(key, name(u)) > 0)) throw new Error('A file went missing');
  const bytes = urls.reduce((sum, u) => sum + files.size(key, name(u)), 0);
  const before = useDownloads.getState().manifests[key]?.surahs[chapter];
  await useDownloads.getState().saveSurah(ref, { chapter, list, files: urls, bytes, syncedAt: Date.now() });
  // A refreshed list may no longer play an old file.
  if (before) {
    const used = new Set(Object.values(useDownloads.getState().manifests[key]?.surahs ?? {}).flatMap((s) => s.files));
    for (const url of before.files) if (!used.has(url)) files.remove(key, name(url));
  }
}

const dropJob = (job: Job) =>
  useDownloads.setState((s) => ({ pending: s.pending.filter((p) => !sameJob(p, job)) }));

let running: Promise<void> | null = null;
/** Set when the queue is asked to run while it is running (the mobile data switch, a reconnect, a new surah). */
let again = false;

/**
 * Works through the queue one surah at a time; a call while it runs joins it, and the queue then
 * goes round once more, so a start asked for mid-run (mobile data just allowed, say) is not lost.
 * Surahs that need files wait for Wi-Fi when mobile data is off, and the ones behind them still run.
 * A surah that fails leaves the queue and is marked; one cut off by the connection stays queued.
 */
export function runQueue(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    // Yield first: with an empty queue the body would otherwise finish, and clear `running`,
    // before `running` is even assigned, leaving every later call joined to a finished run.
    await Promise.resolve();
    try {
      do {
        again = false;
        await onePass();
      } while (again);
    } finally {
      useDownloads.setState({ active: null });
      running = null;
    }
  })();
  return running;
}

async function onePass(): Promise<void> {
  const tried: Job[] = [];
  let waitingForWifi = false;
  for (;;) {
    const job = useDownloads.getState().pending.find((p) => !tried.some((t) => sameJob(t, p)));
    if (!job) break;
    const link = await connection();
    if (link === 'offline') {
      useDownloads.setState({ waiting: 'offline' });
      return;
    }
    tried.push(job);
    const key = refKey(job.ref);
    try {
      await runJob(job, link);
      dropJob(job);
      useDownloads.setState((s) =>
        s.failed[key]?.includes(job.chapter)
          ? { failed: { ...s.failed, [key]: s.failed[key].filter((c) => c !== job.chapter) } }
          : {},
      );
    } catch (e) {
      if (e instanceof Cancelled) continue;
      if (e instanceof Stopped) {
        waitingForWifi = true;
        continue;
      }
      if ((await connection()) === 'offline') {
        useDownloads.setState({ waiting: 'offline' });
        return;
      }
      dropJob(job);
      useDownloads.setState((s) => ({
        failed: { ...s.failed, [key]: [...new Set([...(s.failed[key] ?? []), job.chapter])] },
      }));
    }
  }
  useDownloads.setState({ waiting: waitingForWifi ? 'wifi' : null });
}

let started = false;

/** Loads what is on the phone, refreshes old lists and resumes the queue; again on return to the app and on reconnect. */
export function startDownloads(): void {
  if (started) return;
  started = true;
  const go = () => {
    // Nothing saved ahead of its turn stays past 7 days either.
    pruneAhead();
    useDownloads.getState().loadManifests();
    void refreshStale();
  };
  if (useDownloads.persist.hasHydrated()) go();
  else useDownloads.persist.onFinishHydration(go);
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void refreshStale();
  });
  try {
    Network.addNetworkStateListener((n) => {
      if (n.isConnected && useDownloads.getState().waiting) void runQueue();
    });
  } catch {
    // No network events on this platform: the next return to the app resumes instead.
  }
}
