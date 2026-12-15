import * as Network from 'expo-network';

import { fetchRecitation } from '../../../api/recitationQuery';
import type { AyahAudio } from '../../../api/types';
import { fakeFiles } from '../../../test-utils/fakeDownloadFiles';
import { fileNameForUrl } from '../../fileName';
import { setDownloadFiles } from '../files';
import { refKey, type DownloadRef } from '../manifest';
import { allowMobileData, cancelDownloads, downloadAll, downloadSurah, refreshStale, runQueue } from '../queue';
import { useDownloads } from '../store';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-network', () => ({
  NetworkStateType: { WIFI: 'WIFI', ETHERNET: 'ETHERNET', CELLULAR: 'CELLULAR', UNKNOWN: 'UNKNOWN', VPN: 'VPN' },
  getNetworkStateAsync: jest.fn(),
  addNetworkStateListener: jest.fn(() => ({ remove: jest.fn() })),
}));
jest.mock('../../../api/recitationQuery', () => ({ fetchRecitation: jest.fn() }));

const DAY = 24 * 60 * 60 * 1000;
const qf: DownloadRef = { source: 'qf', id: 7, kind: 'ayah' };
const mp3: DownloadRef = { source: 'mp3quran', id: 'minshawi', kind: 'chapter' };
const ayahs = (chapter: number, n: number): AyahAudio[] =>
  Array.from({ length: n }, (_, i) => ({ verseKey: `${chapter}:${i + 1}`, url: `https://a/${chapter}-${i + 1}.mp3`, segments: [] }));
const flush = () => new Promise((r) => setTimeout(r, 0));
const net = (type: 'WIFI' | 'ETHERNET' | 'CELLULAR' | 'UNKNOWN' | 'VPN' | null) =>
  jest.mocked(Network.getNetworkStateAsync).mockResolvedValue(
    (type ? { type, isConnected: true, isInternetReachable: true } : { type: 'NONE', isConnected: false }) as Network.NetworkState,
  );

let fake: ReturnType<typeof fakeFiles>;
let downloaded: string[];
beforeEach(() => {
  fake = fakeFiles();
  downloaded = [];
  const download = fake.files.download;
  fake.files.download = async (url, key, name) => {
    downloaded.push(url);
    return download(url, key, name);
  };
  setDownloadFiles(fake.files);
  useDownloads.setState({ manifests: {}, pending: [], active: null, waiting: null, failed: {}, allowCellular: false });
  jest.mocked(fetchRecitation).mockReset().mockImplementation(async (_id, chapter) => ayahs(chapter, 3));
  net('WIFI');
});
afterAll(() => setDownloadFiles(undefined));

describe('download queue', () => {
  it('downloads a surah and records it only when every file is on the phone', async () => {
    await downloadSurah(mp3, 36);
    const s = useDownloads.getState();
    expect(s.pending).toEqual([]);
    expect(s.active).toBeNull();
    expect(downloaded).toEqual(['https://a/36-1.mp3', 'https://a/36-2.mp3', 'https://a/36-3.mp3']);
    const saved = s.manifests[refKey(mp3)].surahs[36];
    expect(saved.files).toHaveLength(3);
    expect(saved.bytes).toBe(30);
    expect(fake.manifests.get(refKey(mp3))?.surahs[36]).toBeDefined();
    expect(fetchRecitation).toHaveBeenCalledWith('minshawi', 36, 'chapter', 'mp3quran');
  });

  it('downloads a shared whole-surah file once', async () => {
    jest.mocked(fetchRecitation).mockResolvedValue(
      ayahs(2, 3).map((a) => ({ ...a, url: 'https://m/002.mp3' })),
    );
    await downloadSurah(mp3, 2);
    expect(downloaded).toEqual(['https://m/002.mp3']);
    expect(useDownloads.getState().manifests[refKey(mp3)].surahs[2].bytes).toBe(10);
  });

  it('picks up after the app was closed mid-surah, skipping the files already done', async () => {
    const key = refKey(mp3);
    fake.disk.set(`${key}/${fileNameForUrl('https://a/36-1.mp3')}`, 10);
    fake.disk.set(`${key}/${fileNameForUrl('https://a/36-2.mp3')}`, 10);
    useDownloads.setState({ pending: [{ ref: mp3, chapter: 36 }] });
    await runQueue();
    expect(downloaded).toEqual(['https://a/36-3.mp3']);
    expect(useDownloads.getState().manifests[key].surahs[36].bytes).toBe(30);
  });

  it('waits for Wi-Fi on mobile data until the Learner allows it', async () => {
    net('CELLULAR');
    await downloadSurah(mp3, 36);
    expect(downloaded).toEqual([]);
    expect(useDownloads.getState().waiting).toBe('wifi');
    expect(useDownloads.getState().pending).toEqual([{ ref: mp3, chapter: 36 }]);

    // Turning the switch on starts the waiting queue by itself.
    allowMobileData(true);
    await flush();
    expect(useDownloads.getState().allowCellular).toBe(true);
    expect(downloaded).toHaveLength(3);
    await runQueue(); // joins the run the switch started, so it ends inside this test
    expect(useDownloads.getState().waiting).toBeNull();
  });

  it('waits for a connection when offline', async () => {
    net(null);
    await downloadSurah(mp3, 36);
    expect(fetchRecitation).not.toHaveBeenCalled();
    expect(useDownloads.getState().waiting).toBe('offline');
  });

  it('brings Al-Fatihah first for a Quran.com ayah reciter, for the basmala', async () => {
    await downloadSurah(qf, 36);
    expect(jest.mocked(fetchRecitation).mock.calls.map((c) => c[1])).toEqual([1, 36]);
    expect(Object.keys(useDownloads.getState().manifests[refKey(qf)].surahs)).toEqual(['1', '36']);
  });

  it('leaves a surah whose file failed out of the phone list, keeps it queued and moves on', async () => {
    const download = fake.files.download;
    fake.files.download = async (url, key, name) => {
      if (url === 'https://a/36-2.mp3') throw new Error('network');
      return download(url, key, name);
    };
    useDownloads.setState({ pending: [{ ref: mp3, chapter: 36 }, { ref: mp3, chapter: 37 }] });
    await runQueue();
    const s = useDownloads.getState();
    expect(s.manifests[refKey(mp3)].surahs[36]).toBeUndefined();
    expect(s.manifests[refKey(mp3)].surahs[37]).toBeDefined();
    // A failed surah leaves the queue: it is tried again only when the Learner asks.
    expect(s.pending).toEqual([]);
    expect(s.failed[refKey(mp3)]).toEqual([36]);
    expect(s.active).toBeNull();
    await runQueue();
    expect(jest.mocked(fetchRecitation).mock.calls.filter((c) => c[1] === 36)).toHaveLength(1);
  });

  it('stops the other files of a surah when one fails, and leaves no progress behind', async () => {
    jest.mocked(fetchRecitation).mockImplementation(async (_id, chapter) => ayahs(chapter, 9));
    const download = fake.files.download;
    fake.files.download = async (url, key, name) => {
      if (url === 'https://a/36-2.mp3') throw new Error('503');
      await flush();
      return download(url, key, name);
    };
    await downloadSurah(mp3, 36);
    await flush();
    await flush();
    expect(downloaded).not.toContain('https://a/36-9.mp3');
    expect(useDownloads.getState().active).toBeNull();
    expect(useDownloads.getState().failed[refKey(mp3)]).toEqual([36]);
  });

  it('keeps a surah queued when the connection drops halfway', async () => {
    fake.files.download = async () => {
      net(null);
      throw new Error('offline');
    };
    await downloadSurah(mp3, 36);
    const s = useDownloads.getState();
    expect(s.pending).toEqual([{ ref: mp3, chapter: 36 }]);
    expect(s.failed[refKey(mp3)]).toBeUndefined();
    expect(s.waiting).toBe('offline');
  });

  it('never records a surah as on the phone while one of its files is missing', async () => {
    const download = fake.files.download;
    fake.files.download = async (url, key, name) => {
      const size = await download(url, key, name);
      // The folder was cleared under it (a Remove all, say).
      if (url === 'https://a/36-3.mp3') fake.disk.delete(`${key}/${fileNameForUrl('https://a/36-1.mp3')}`);
      return size;
    };
    await downloadSurah(mp3, 36);
    expect(useDownloads.getState().manifests[refKey(mp3)]?.surahs[36]).toBeUndefined();
    expect(useDownloads.getState().failed[refKey(mp3)]).toEqual([36]);
  });

  it('does not record a surah the server gave no ayat for', async () => {
    jest.mocked(fetchRecitation).mockResolvedValue([]);
    await downloadSurah(mp3, 36);
    expect(useDownloads.getState().manifests[refKey(mp3)]?.surahs[36]).toBeUndefined();
    expect(useDownloads.getState().failed[refKey(mp3)]).toEqual([36]);
  });

  it('counts only Wi-Fi and Ethernet as free to download on; anything else waits like mobile data', async () => {
    for (const type of ['UNKNOWN', 'VPN'] as const) {
      net(type);
      await downloadSurah(mp3, 36);
      expect(useDownloads.getState().waiting).toBe('wifi');
      expect(downloaded).toEqual([]);
    }
    jest.mocked(Network.getNetworkStateAsync).mockRejectedValue(new Error('no module'));
    await runQueue();
    expect(useDownloads.getState().waiting).toBe('wifi');
    net('ETHERNET');
    await runQueue();
    expect(downloaded).toHaveLength(3);
  });

  it('queues every surah not already on the phone, in order', async () => {
    useDownloads.setState({
      manifests: { [refKey(mp3)]: { ref: mp3, surahs: { 2: { chapter: 2, list: [], files: [], bytes: 0, syncedAt: Date.now() } } } },
    });
    net(null);
    await downloadAll(mp3);
    const chapters = useDownloads.getState().pending.map((j) => j.chapter);
    expect(chapters).toHaveLength(113);
    expect(chapters.slice(0, 3)).toEqual([1, 3, 4]);
    cancelDownloads(mp3);
    expect(useDownloads.getState().pending).toEqual([]);
  });

  it('refreshes a list over 3 days old, fetching only what changed', async () => {
    const old = Date.now() - 4 * DAY;
    const key = refKey(mp3);
    const list = ayahs(36, 3);
    useDownloads.setState({
      manifests: { [key]: { ref: mp3, surahs: { 36: { chapter: 36, list, files: list.map((a) => a.url), bytes: 30, syncedAt: old } } } },
    });
    for (const a of list) fake.disk.set(`${key}/${fileNameForUrl(a.url)}`, 10);
    net('CELLULAR');
    await refreshStale();
    expect(downloaded).toEqual([]);
    expect(useDownloads.getState().manifests[key].surahs[36].syncedAt).toBeGreaterThan(old);
    expect(useDownloads.getState().pending).toEqual([]);
  });

  it('still downloads after a run that found nothing to do', async () => {
    await runQueue();
    await downloadSurah(mp3, 36);
    expect(downloaded).toHaveLength(3);
  });

  it('does not spend mobile data on the ayah lists of surahs that must wait for Wi-Fi', async () => {
    net('CELLULAR');
    await downloadAll(mp3);
    expect(fetchRecitation).not.toHaveBeenCalled();
    expect(useDownloads.getState().waiting).toBe('wifi');
    expect(useDownloads.getState().pending).toHaveLength(114);
  });

  it('starts the surahs waiting for Wi-Fi when mobile data is allowed while the queue is busy', async () => {
    net('CELLULAR');
    const key = refKey(mp3);
    // Surah 2 is on the phone and due a refresh, which may run on mobile data; its list is slow.
    useDownloads.setState({
      manifests: { [key]: { ref: mp3, surahs: { 2: { chapter: 2, list: ayahs(2, 3), files: ayahs(2, 3).map((a) => a.url), bytes: 30, syncedAt: Date.now() - 4 * DAY } } } },
      pending: [{ ref: mp3, chapter: 36 }, { ref: mp3, chapter: 2 }],
    });
    for (const a of ayahs(2, 3)) fake.disk.set(`${key}/${fileNameForUrl(a.url)}`, 10);
    let release = () => {};
    const gate = new Promise<void>((r) => (release = r));
    jest.mocked(fetchRecitation).mockImplementation(async (_id, chapter) => {
      if (chapter === 2) await gate;
      return ayahs(chapter, 3);
    });
    const run = runQueue();
    while (!jest.mocked(fetchRecitation).mock.calls.some((c) => c[1] === 2)) await flush();
    allowMobileData(true);
    release();
    await run;
    expect(downloaded).toEqual(['https://a/36-1.mp3', 'https://a/36-2.mp3', 'https://a/36-3.mp3']);
    expect(useDownloads.getState().waiting).toBeNull();
  });

  it('shows how far a big whole-surah file has come, not just whether it is finished', async () => {
    let release = () => {};
    const gate = new Promise<void>((r) => (release = r));
    fake.files.download = async (_url, key, name, _signal, onBytes) => {
      onBytes?.(67_000_000, 268_000_000);
      await gate;
      fake.disk.set(`${key}/${name}`, 268_000_000);
      return 268_000_000;
    };
    jest.mocked(fetchRecitation).mockImplementation(async () => [
      { verseKey: '2:1', url: 'https://m/002.mp3', segments: [], startMs: 0, endMs: 1 },
      { verseKey: '2:2', url: 'https://m/002.mp3', segments: [], startMs: 1, endMs: 2 },
    ]);
    const run = downloadSurah(mp3, 2);
    for (let i = 0; i < 20 && !useDownloads.getState().active?.bytes; i++) await flush();
    expect(useDownloads.getState().active).toMatchObject({ chapter: 2, fraction: 0.25, bytes: 67_000_000, bytesTotal: 268_000_000 });
    release();
    await run;
    expect(useDownloads.getState().active).toBeNull();
  });
});

