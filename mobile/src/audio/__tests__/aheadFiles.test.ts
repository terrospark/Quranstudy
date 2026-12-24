import { dropAhead, finishAhead, isSavingAhead, pruneAhead, saveAhead, savedAhead } from '../aheadFiles';
import { fileNameForUrl } from '../fileName';

interface Entry { size: number; lastModified: number }
const mockDisk = new Map<string, Entry>();
interface Job { url: string; uri: string; signal: AbortSignal; finish: () => void; fail: () => void }
const mockJobs: Job[] = [];

jest.mock('expo-file-system', () => {
  class MockFile {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = `file:///cache/${String(parts.at(-1))}`;
    }
    get exists() { return mockDisk.has(this.uri); }
    get size() { return mockDisk.get(this.uri)?.size ?? 0; }
    get lastModified() { return mockDisk.get(this.uri)?.lastModified ?? null; }
    delete() { mockDisk.delete(this.uri); }
    static downloadFileAsync(url: string, to: MockFile, options: { signal: AbortSignal }) {
      return new Promise((resolve, reject) => {
        // A part-written file, as on a phone.
        mockDisk.set(to.uri, { size: 10, lastModified: Date.now() });
        options.signal.addEventListener('abort', () => reject(new Error('aborted')));
        mockJobs.push({
          url,
          uri: to.uri,
          signal: options.signal,
          finish: () => {
            mockDisk.set(to.uri, { size: 2048, lastModified: Date.now() });
            resolve(to);
          },
          fail: () => reject(new Error('offline')),
        });
      });
    }
  }
  class MockDirectory {
    exists = true;
    create() {}
    list() { return [...mockDisk.keys()].map((uri) => new MockFile(uri.split('/').at(-1))); }
  }
  return { File: MockFile, Directory: MockDirectory, Paths: { cache: 'file:///cache' } };
});

const DAY = 24 * 60 * 60 * 1000;
const u = (n: number | string) => `https://a.example/${n}.mp3`;
const path = (url: string) => `file:///cache/${fileNameForUrl(url)}`;
const settle = async () => { for (let i = 0; i < 10; i += 1) await Promise.resolve(); };
const finishAll = async () => {
  for (let i = 0; i < mockJobs.length; i += 1) {
    mockJobs[i].finish();
    await settle();
  }
};

beforeEach(async () => {
  await finishAll();
  mockJobs.length = 0;
  mockDisk.clear();
});

it('saves one file at a time and gives back only whole copies', async () => {
  expect(saveAhead(u(1))).toBe(true);
  expect(saveAhead(u(2))).toBe(true);
  expect(saveAhead(u(1))).toBe(true);
  expect(mockJobs.map((j) => j.url)).toEqual([u(1)]);
  expect(savedAhead(u(1))).toBeNull();
  mockJobs[0].finish();
  await settle();
  expect(savedAhead(u(1))).toBe(path(u(1)));
  expect(mockJobs.map((j) => j.url)).toEqual([u(1), u(2)]);
  // Already here: nothing more to fetch.
  expect(saveAhead(u(1))).toBe(true);
  expect(isSavingAhead(u(1))).toBe(false);
});

it('drops the oldest waiting request when the Learner skips on', async () => {
  [1, 2, 3, 4, 5].forEach((n) => saveAhead(u(n)));
  await finishAll();
  expect(mockJobs.map((j) => j.url)).toEqual([u(1), u(3), u(4), u(5)]);
});

it('never keeps or plays a copy past 7 days', () => {
  mockDisk.set(path(u('old')), { size: 9, lastModified: Date.now() - 7 * DAY });
  mockDisk.set(path(u('new')), { size: 9, lastModified: Date.now() - 6 * DAY });
  pruneAhead();
  expect([...mockDisk.keys()]).toEqual([path(u('new'))]);
  mockDisk.set(path(u('old')), { size: 9, lastModified: Date.now() - 7 * DAY });
  expect(savedAhead(u('old'))).toBeNull();
  expect(mockDisk.has(path(u('old')))).toBe(false);
});

it('keeps the newest 60, and never clears the one last handed to the player', () => {
  for (let n = 0; n < 65; n += 1) mockDisk.set(path(u(n)), { size: 9, lastModified: Date.now() - n * 1000 });
  expect(savedAhead(u(64))).toBe(path(u(64)));
  pruneAhead();
  expect(mockDisk.size).toBe(61);
  expect(mockDisk.has(path(u(64)))).toBe(true);
  expect(mockDisk.has(path(u(63)))).toBe(false);
});

it('leaves nothing behind when a file cannot be fetched, and goes on to the next', async () => {
  saveAhead(u(1));
  saveAhead(u(2));
  mockJobs[0].fail();
  await settle();
  expect(mockDisk.has(path(u(1)))).toBe(false);
  expect(mockJobs[1].url).toBe(u(2));
});

it('waits for a file on its way, up to the limit, then calls it off', async () => {
  saveAhead(u(1));
  const arriving = finishAhead(u(1), 1000);
  mockJobs[0].finish();
  expect(await arriving).toBe(path(u(1)));

  saveAhead(u(2));
  expect(await finishAhead(u(2), 5)).toBeNull();
  expect(mockJobs[1].signal.aborted).toBe(true);
  await settle();
  expect(mockDisk.has(path(u(2)))).toBe(false);
});

it('takes a file whose turn has come out of the queue, so it is not fetched twice', async () => {
  saveAhead(u(1));
  saveAhead(u(2));
  expect(await finishAhead(u(2), 5)).toBeNull();
  await finishAll();
  expect(mockJobs.map((j) => j.url)).toEqual([u(1)]);
});

it('forgets a copy that would not play', () => {
  mockDisk.set(path(u(1)), { size: 9, lastModified: Date.now() });
  dropAhead(u(1));
  expect(savedAhead(u(1))).toBeNull();
});
