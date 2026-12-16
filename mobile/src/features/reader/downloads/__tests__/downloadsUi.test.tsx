import { fireEvent, render, screen } from '@testing-library/react-native';

import { refKey, type DownloadRef } from '../../../../audio/downloads/manifest';
import { allowMobileData, cancelDownloads, downloadAll, downloadSurah } from '../../../../audio/downloads/queue';
import { useDownloads } from '../../../../audio/downloads/store';
import { ReciterDownloads } from '../ReciterDownloads';
import { SurahDownloadRow } from '../SurahDownloadRow';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../../../haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('../../../../audio/downloads/queue', () => ({
  downloadSurah: jest.fn(async () => undefined),
  downloadAll: jest.fn(async () => undefined),
  cancelDownloads: jest.fn(),
  allowMobileData: jest.fn(),
}));
jest.mock('../../../../ui/a11y', () => ({
  ...jest.requireActual('../../../../ui/a11y'),
  useA11y: () => ({ reduceMotion: true, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));

const ref: DownloadRef = { source: 'mp3quran', id: 5, kind: 'chapter' };
const key = refKey(ref);
const saved = (chapter: number) => ({ chapter, list: [], files: [], bytes: 3 * 1024 * 1024, syncedAt: Date.now() });

beforeEach(() => {
  jest.clearAllMocks();
  useDownloads.setState({ manifests: {}, pending: [], active: null, waiting: null, failed: {}, allowCellular: false });
});

describe('SurahDownloadRow', () => {
  it('downloads the surah when pressed', async () => {
    await render(<SurahDownloadRow reciter={ref} chapter={36} />);
    await fireEvent.press(screen.getByLabelText('Download this surah for offline'));
    expect(downloadSurah).toHaveBeenCalledWith(ref, 36);
  });

  it('shows a downloaded surah with a way to remove it', async () => {
    const removeSurah = jest.fn(async () => undefined);
    useDownloads.setState({ manifests: { [key]: { ref, surahs: { 36: saved(36) } } }, removeSurah });
    await render(<SurahDownloadRow reciter={ref} chapter={36} />);
    expect(screen.getByText('On your phone · 3 MB')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Remove this surah from your phone'));
    expect(removeSurah).toHaveBeenCalledWith(ref, 36);
  });

  it('does not start a second download while one is under way', async () => {
    useDownloads.setState({ pending: [{ ref, chapter: 36 }], active: { key, chapter: 36, done: 1, total: 2, fraction: 0.5, bytes: 0, bytesTotal: 0 } });
    await render(<SurahDownloadRow reciter={ref} chapter={36} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Downloading, 50%' }));
    expect(downloadSurah).not.toHaveBeenCalled();
    expect(screen.getByTestId('surah-download-progress').props.accessibilityValue).toMatchObject({ now: 50 });
  });
});

describe('Al-Fatihah row', () => {
  it('says it is kept for the basmala instead of offering Remove', async () => {
    const qf: DownloadRef = { source: 'qf', id: 7, kind: 'ayah' };
    useDownloads.setState({ manifests: { [refKey(qf)]: { ref: qf, surahs: { 1: saved(1), 36: saved(36) } } } });
    await render(<SurahDownloadRow reciter={qf} chapter={1} />);
    expect(screen.queryByLabelText('Remove this surah from your phone')).toBeNull();
    expect(screen.getByText('Kept for the basmala of your other surahs')).toBeTruthy();
  });
});

describe('ReciterDownloads', () => {
  it('offers Download all when nothing is on the phone', async () => {
    await render(<ReciterDownloads reciter={ref} />);
    expect(screen.getByText('Nothing on your phone yet')).toBeTruthy();
    expect(screen.queryByTestId('downloads-remove')).toBeNull();
    await fireEvent.press(screen.getByTestId('downloads-all'));
    expect(downloadAll).toHaveBeenCalledWith(ref);
  });

  it('offers Stop while downloads are queued, and Remove all once something is saved', async () => {
    const removeReciter = jest.fn(async () => undefined);
    useDownloads.setState({
      manifests: { [key]: { ref, surahs: { 1: saved(1) } } },
      pending: [{ ref, chapter: 2 }],
      waiting: 'wifi',
      removeReciter,
    });
    await render(<ReciterDownloads reciter={ref} />);
    expect(screen.getByText('On your phone: 1 surah, 3 MB')).toBeTruthy();
    expect(screen.getByText('Waiting for Wi-Fi')).toBeTruthy();
    expect(screen.queryByTestId('downloads-all')).toBeNull();
    await fireEvent.press(screen.getByTestId('downloads-cancel'));
    expect(cancelDownloads).toHaveBeenCalledWith(ref);
    await fireEvent.press(screen.getByTestId('downloads-remove'));
    expect(removeReciter).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('downloads-remove-keep'));
    expect(removeReciter).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('downloads-remove'));
    await fireEvent.press(screen.getByTestId('downloads-remove-yes'));
    expect(removeReciter).toHaveBeenCalledWith(ref);
  });

  it('lets the Learner allow downloads over mobile data', async () => {
    await render(<ReciterDownloads reciter={ref} />);
    await fireEvent(screen.getByTestId('downloads-cellular'), 'valueChange', true);
    expect(allowMobileData).toHaveBeenCalledWith(true);
  });

  it('says how many surahs could not finish and offers Download all again', async () => {
    useDownloads.setState({ failed: { [key]: [2, 3] } });
    await render(<ReciterDownloads reciter={ref} />);
    expect(screen.getByText("2 surahs couldn't finish")).toBeTruthy();
    expect(screen.getByTestId('downloads-all')).toBeTruthy();
    expect(screen.queryByTestId('downloads-cancel')).toBeNull();
  });

  it('shows the surah coming down by size, with a progress bar and a map of the 114 surahs', async () => {
    const MB = 1024 * 1024;
    useDownloads.setState({
      manifests: { [key]: { ref, surahs: { 1: saved(1) } } },
      pending: [{ ref, chapter: 2 }],
      active: { key, chapter: 2, done: 0, total: 1, fraction: 0.25, bytes: 67 * MB, bytesTotal: 268 * MB },
    });
    await render(<ReciterDownloads reciter={ref} />);
    expect(screen.getByText('Downloading, 67 MB of 268 MB')).toBeTruthy();
    expect(screen.getByTestId('downloads-progress').props.accessibilityValue).toMatchObject({ now: 25 });
    expect(screen.getAllByTestId(/^downloads-bead-/)).toHaveLength(114);
  });

  it('explains what the mobile data switch does', async () => {
    await render(<ReciterDownloads reciter={ref} />);
    // The words sit beside the switch for the eye; screen readers hear them as the switch's hint.
    expect(screen.getByText('When off, downloads wait for Wi-Fi', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId('downloads-cellular').props.accessibilityHint).toBe('When off, downloads wait for Wi-Fi');
  });
});

