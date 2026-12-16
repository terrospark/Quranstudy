import type { AyahAudio } from '../../../api/types';
import { fileNameForUrl } from '../../fileName';
import { fakeFiles } from '../../../test-utils/fakeDownloadFiles';
import { setDownloadFiles } from '../files';
import { FRESH_MS, refKey, type DownloadRef, type SurahDownload } from '../manifest';
import { isDownloadedFile, useDownloads } from '../store';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const DAY = 24 * 60 * 60 * 1000;
const NOW = 100 * DAY;

const qf: DownloadRef = { source: 'qf', id: 7, kind: 'ayah' };
const mp3: DownloadRef = { source: 'mp3quran', id: 'minshawi', kind: 'chapter' };
const ayah = (verseKey: string, url: string): AyahAudio => ({ verseKey, url, segments: [] });

function surah(chapter: number, urls: string[], syncedAt = NOW): SurahDownload {
  return { chapter, list: urls.map((u, i) => ayah(`${chapter}:${i + 1}`, u)), files: [...new Set(urls)], bytes: 10 * urls.length, syncedAt };
}

function seed(fake: ReturnType<typeof fakeFiles>, ref: DownloadRef, surahs: SurahDownload[]) {
  const key = refKey(ref);
  fake.manifests.set(key, { ref, surahs: Object.fromEntries(surahs.map((s) => [s.chapter, s])) });
  for (const s of surahs) for (const u of s.files) fake.disk.set(`${key}/${fileNameForUrl(u)}`, 10);
}

let fake: ReturnType<typeof fakeFiles>;
beforeEach(() => {
  fake = fakeFiles();
  setDownloadFiles(fake.files);
  useDownloads.setState({ manifests: {}, pending: [], active: null, waiting: null, failed: {}, allowCellular: false });
});
afterAll(() => setDownloadFiles(undefined));

describe('downloads store', () => {
  it('gives the saved ayah list while it is fresh, and nothing once 8 days old', () => {
    seed(fake, qf, [surah(2, ['https://a/2-1.mp3'], NOW)]);
    useDownloads.getState().loadManifests();
    const { savedList } = useDownloads.getState();
    expect(savedList(qf, 2, NOW)?.map((a) => a.verseKey)).toEqual(['2:1']);
    expect(savedList(qf, 2, NOW + FRESH_MS)).not.toBeNull();
    expect(savedList(qf, 2, NOW + 8 * DAY)).toBeNull();
    expect(savedList(qf, 3, NOW)).toBeNull();
    expect(savedList(mp3, 2, NOW)).toBeNull();
  });

  it('plays a downloaded file from the phone and anything else from the network', () => {
    seed(fake, mp3, [surah(36, ['https://m/036.mp3', 'https://m/036.mp3'])]);
    useDownloads.getState().loadManifests();
    const { localAudio } = useDownloads.getState();
    expect(localAudio('https://m/036.mp3', NOW)).toBe(`file:///docs/${refKey(mp3)}/${fileNameForUrl('https://m/036.mp3')}`);
    expect(localAudio('https://m/037.mp3', NOW)).toBeNull();
    expect(localAudio('https://m/036.mp3', NOW + 8 * DAY)).toBeNull();
  });

  it('does not offer a file that has gone from the phone', () => {
    seed(fake, mp3, [surah(36, ['https://m/036.mp3'])]);
    useDownloads.getState().loadManifests();
    fake.disk.clear();
    expect(useDownloads.getState().localAudio('https://m/036.mp3', NOW)).toBeNull();
  });

  it('keeps Al-Fatihah for the basmala while other surahs of an ayah reciter remain', async () => {
    seed(fake, qf, [surah(1, ['https://a/1-1.mp3', 'https://a/1-2.mp3']), surah(2, ['https://a/2-1.mp3'])]);
    useDownloads.getState().loadManifests();
    await useDownloads.getState().removeSurah(qf, 1);
    expect(Object.keys(useDownloads.getState().manifests[refKey(qf)].surahs)).toEqual(['1', '2']);

    await useDownloads.getState().removeSurah(qf, 2);
    expect(useDownloads.getState().manifests[refKey(qf)].surahs[2]).toBeUndefined();
    expect(fake.disk.has(`${refKey(qf)}/${fileNameForUrl('https://a/2-1.mp3')}`)).toBe(false);

    await useDownloads.getState().removeSurah(qf, 1);
    expect(useDownloads.getState().manifests[refKey(qf)]).toBeUndefined();
    expect(fake.removedFolders).toContain(refKey(qf));
  });

  it('removes a surah and only the files no other surah plays', async () => {
    seed(fake, mp3, [surah(1, ['https://m/shared.mp3']), surah(2, ['https://m/shared.mp3', 'https://m/002.mp3'])]);
    useDownloads.getState().loadManifests();
    await useDownloads.getState().removeSurah(mp3, 2);
    const key = refKey(mp3);
    expect(Object.keys(useDownloads.getState().manifests[key].surahs)).toEqual(['1']);
    expect(fake.disk.has(`${key}/${fileNameForUrl('https://m/shared.mp3')}`)).toBe(true);
    expect(fake.disk.has(`${key}/${fileNameForUrl('https://m/002.mp3')}`)).toBe(false);
    expect(fake.manifests.get(key)?.surahs[2]).toBeUndefined();
  });

  it('removes a whole reciter and its queued surahs', async () => {
    seed(fake, mp3, [surah(1, ['https://m/001.mp3'])]);
    useDownloads.getState().loadManifests();
    useDownloads.setState({ pending: [{ ref: mp3, chapter: 2 }, { ref: qf, chapter: 3 }] });
    await useDownloads.getState().removeReciter(mp3);
    expect(useDownloads.getState().manifests[refKey(mp3)]).toBeUndefined();
    expect(fake.removedFolders).toEqual([refKey(mp3)]);
    expect(useDownloads.getState().pending).toEqual([{ ref: qf, chapter: 3 }]);
    expect(useDownloads.getState().localAudio('https://m/001.mp3', NOW)).toBeNull();
  });

  it('remembers only the mobile data choice and the queue', () => {
    const persisted = useDownloads.persist.getOptions().partialize?.(useDownloads.getState());
    expect(Object.keys(persisted as object).sort()).toEqual(['allowCellular', 'pending']);
    expect(useDownloads.persist.getOptions().name).toBe('jariya-downloads');
  });

  it('treats an empty saved list as nothing saved, so the surah is asked for again', () => {
    seed(fake, mp3, [surah(2, [], NOW)]);
    useDownloads.getState().loadManifests();
    expect(useDownloads.getState().savedList(mp3, 2, NOW)).toBeNull();
  });

  it('keeps the folder while another surah of the reciter is still coming down', async () => {
    seed(fake, mp3, [surah(2, ['https://m/002.mp3'])]);
    useDownloads.getState().loadManifests();
    const key = refKey(mp3);
    fake.disk.set(`${key}/${fileNameForUrl('https://m/003.mp3')}`, 10);
    useDownloads.setState({ pending: [{ ref: mp3, chapter: 3 }], active: { key, chapter: 3, done: 1, total: 1, fraction: 1, bytes: 0, bytesTotal: 0 } });
    await useDownloads.getState().removeSurah(mp3, 2);
    expect(fake.removedFolders).toEqual([]);
    expect(fake.disk.has(`${key}/${fileNameForUrl('https://m/002.mp3')}`)).toBe(false);
    expect(fake.disk.has(`${key}/${fileNameForUrl('https://m/003.mp3')}`)).toBe(true);
    expect(useDownloads.getState().manifests[key]).toBeUndefined();
  });

  it('a surah removed while it is being saved stays removed', async () => {
    const saving = useDownloads.getState().saveSurah(mp3, surah(2, ['https://m/002.mp3']));
    const removing = useDownloads.getState().removeSurah(mp3, 2);
    await Promise.all([saving, removing]);
    expect(useDownloads.getState().manifests[refKey(mp3)]?.surahs[2]).toBeUndefined();
    expect(fake.manifests.get(refKey(mp3))?.surahs[2]).toBeUndefined();
  });

  it('knows a downloaded file even once its list is too old to use', () => {
    seed(fake, mp3, [surah(2, ['https://m/002.mp3'], NOW - 30 * DAY)]);
    useDownloads.getState().loadManifests();
    expect(isDownloadedFile('https://m/002.mp3')).toBe(true);
    expect(isDownloadedFile('https://m/003.mp3')).toBe(false);
  });

  it('a reciter removed while one of its surahs is being saved stays removed', async () => {
    const saving = useDownloads.getState().saveSurah(mp3, surah(2, ['https://m/002.mp3']));
    const removing = useDownloads.getState().removeReciter(mp3);
    await Promise.all([saving, removing]);
    expect(useDownloads.getState().manifests[refKey(mp3)]).toBeUndefined();
    expect(fake.manifests.has(refKey(mp3))).toBe(false);
  });
});

