import * as Network from 'expo-network';
import { AppState } from 'react-native';
import { ApiError } from '../../api/client';
import { fetchPage as fetchPageFromApi } from '../../api/pageVerses';
import { useReaderSettings } from '../../features/reader/readerSettings';
import { disk, phone } from '../../test-utils/memoryFileSystem';
import { __resetQuranDownloadForTests, countSavedPages, downloadQuranNow, QURAN_PAGES, saveQuran, stopQuranDownload, useQuranDownload } from '../download';
import { forgetPageIndex } from '../pageFiles';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-file-system', () => require('../../test-utils/memoryFileSystem'));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-network', () => ({
  NetworkStateType: { WIFI: 'WIFI', ETHERNET: 'ETHERNET', CELLULAR: 'CELLULAR', UNKNOWN: 'UNKNOWN' },
  getNetworkStateAsync: jest.fn(),
  addNetworkStateListener: jest.fn(() => ({ remove: jest.fn() })),
}));
jest.mock('../../api/pageVerses', () => ({ fetchPage: jest.fn() }));

const fetchPage = jest.mocked(fetchPageFromApi);
const net = (type: 'WIFI' | 'CELLULAR' | null) =>
  jest.mocked(Network.getNetworkStateAsync).mockResolvedValue(
    (type ? { type, isConnected: true, isInternetReachable: true } : { type: 'NONE', isConnected: false }) as Network.NetworkState,
  );
const DAY = 24 * 60 * 60 * 1000;
const put = (page: number, translationId = 20, days = 0) =>
  disk.set(`cache/qcf-v2/pages/p${page}_t${translationId}.json`, { content: '[{}]', modified: Date.now() - days * DAY });
const saveAllBut = (missing: number[]) => {
  for (let p = 1; p <= QURAN_PAGES; p++) if (!missing.includes(p)) put(p);
};
const asked = () => fetchPage.mock.calls.map((c) => c[0]);
/** Runs a pass to its end, through its pauses between requests. */
async function run(start: () => Promise<void>) {
  const done = start();
  await jest.advanceTimersByTimeAsync(10_000);
  await done;
}

beforeEach(() => {
  jest.useFakeTimers();
  disk.clear();
  phone.full = false;
  forgetPageIndex();
  __resetQuranDownloadForTests();
  useReaderSettings.setState({ translationId: 20 });
  fetchPage.mockReset().mockResolvedValue({ verses: [{ verseKey: '1:1' }], synced: true } as never);
  net('WIFI');
});
afterEach(() => {
  __resetQuranDownloadForTests();
  jest.useRealTimers();
});

describe('saving the Quran on the phone', () => {
  it('carries on from the pages already there', async () => {
    saveAllBut([7, 300, 604]);
    await run(saveQuran);
    expect(asked()).toEqual([7, 300, 604]);
    expect(useQuranDownload.getState()).toMatchObject({ saved: 604, status: 'idle' });
  });

  it('fetches missing pages before old ones, and leaves fresh ones alone', async () => {
    saveAllBut([300]);
    put(5, 20, 4.5);
    await run(saveQuran);
    expect(asked()).toEqual([300, 5]);
  });

  it('waits for Wi-Fi, unless the Learner asks for it now', async () => {
    saveAllBut([7]);
    net('CELLULAR');
    await run(saveQuran);
    expect(asked()).toEqual([]);
    expect(useQuranDownload.getState().status).toBe('waitingForWifi');
    await run(downloadQuranNow);
    expect(asked()).toEqual([7]);
    // Only that once.
    put(8, 20, 5);
    await run(saveQuran);
    expect(asked()).toEqual([7]);
  });

  it('carries on with mobile data after the app was left, once the Learner asked for it', async () => {
    saveAllBut([7, 8, 9]);
    net('CELLULAR');
    const was = AppState.currentState;
    fetchPage.mockImplementationOnce(async () => {
      Object.assign(AppState, { currentState: 'background' });
      return { verses: [{ verseKey: '1:1' }], synced: true } as never;
    });
    await run(downloadQuranNow);
    expect(useQuranDownload.getState().saved).toBeLessThan(604);
    Object.assign(AppState, { currentState: was });
    await run(saveQuran);
    expect(useQuranDownload.getState()).toMatchObject({ saved: 604, status: 'idle' });
  });

  it('by itself, leaves most of a shared connection to others', async () => {
    const done = saveQuran();
    await jest.advanceTimersByTimeAsync(60_000);
    expect(asked().length).toBeLessThanOrEqual(122);
    const stop = stopQuranDownload();
    await run(() => Promise.all([done, stop]).then(() => undefined));
  });

  it('is complete within a week for a Learner who opens the app for a minute a day', async () => {
    const was = AppState.currentState;
    try {
      for (let day = 0; day < 7; day++) {
        Object.assign(AppState, { currentState: 'active' });
        const done = saveQuran();
        await jest.advanceTimersByTimeAsync(60_000);
        Object.assign(AppState, { currentState: 'background' });
        await jest.advanceTimersByTimeAsync(DAY - 60_000);
        await done;
      }
      forgetPageIndex();
      countSavedPages();
      expect(useQuranDownload.getState().saved).toBe(604);
    } finally {
      Object.assign(AppState, { currentState: was });
    }
  });

  it('says it is offline and asks for nothing', async () => {
    net(null);
    await run(saveQuran);
    expect(asked()).toEqual([]);
    expect(useQuranDownload.getState().status).toBe('offline');
  });

  it('backs off at once when the server says it is busy, then tries again by itself', async () => {
    saveAllBut([7]);
    fetchPage.mockRejectedValueOnce(new ApiError(429, 'rate_limited', 'Slow down'));
    await run(saveQuran);
    expect(useQuranDownload.getState().status).toBe('paused');
    // Coming back to the app does not cut the wait short.
    await run(saveQuran);
    expect(asked()).toEqual([7]);
    await jest.advanceTimersByTimeAsync(5 * 60_000 + 1_000);
    expect(asked()).toEqual([7, 7]);
    expect(useQuranDownload.getState()).toMatchObject({ saved: 604, status: 'idle' });
  });

  it('gives up for now after a few failures, rather than asking for every page', async () => {
    fetchPage.mockRejectedValue(new ApiError(500, 'server', 'Down'));
    await run(saveQuran);
    expect(asked().length).toBeLessThanOrEqual(4);
    expect(useQuranDownload.getState().status).toBe('paused');
  });

  it('collects nothing while the server has no synced copy, and carries on once it has', async () => {
    fetchPage.mockResolvedValue({ verses: [{ verseKey: '1:1' }], synced: false } as never);
    await run(saveQuran);
    expect(asked().length).toBeLessThanOrEqual(2);
    expect(disk.size).toBe(0);
    expect(useQuranDownload.getState().status).toBe('paused');
    saveAllBut([7]);
    fetchPage.mockResolvedValue({ verses: [{ verseKey: '1:1' }], synced: true } as never);
    await jest.advanceTimersByTimeAsync(5 * 60_000 + 10_000);
    expect(useQuranDownload.getState()).toMatchObject({ saved: 604, status: 'idle' });
  });

  it('stops when the phone is full', async () => {
    phone.full = true;
    await run(saveQuran);
    expect(asked().length).toBeLessThanOrEqual(2);
    expect(useQuranDownload.getState().status).toBe('paused');
  });

  it('keeps the old translation until the new one is complete', async () => {
    saveAllBut([]);
    useReaderSettings.setState({ translationId: 131 });
    for (let p = 1; p <= QURAN_PAGES; p++) if (p !== 9) put(p, 131);
    fetchPage.mockRejectedValueOnce(new ApiError(500, 'server', 'Down'));
    await run(saveQuran);
    expect(disk.size).toBe(604 + 603);
    await run(downloadQuranNow);
    expect(disk.size).toBe(604);
    expect([...disk.keys()].every((k) => k.includes('_t131'))).toBe(true);
  });

  it('stays stopped once cancelled, and starts again when asked, even straight away', async () => {
    saveAllBut([7, 8, 9]);
    const first = saveQuran();
    const stopping = stopQuranDownload();
    await run(async () => { await first; await stopping; });
    const before = asked().length;
    await run(saveQuran);
    expect(asked()).toHaveLength(before);
    const running = downloadQuranNow();
    const stop = stopQuranDownload();
    await run(() => Promise.all([running, stop, downloadQuranNow()]).then(() => undefined));
    expect(useQuranDownload.getState()).toMatchObject({ wanted: true, saved: 604 });
  });
});
