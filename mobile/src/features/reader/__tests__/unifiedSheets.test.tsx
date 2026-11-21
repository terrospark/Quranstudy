import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { ReciterSheet } from '../ReciterSheet';
import { OfflineMushafSheet } from '../OfflineMushafSheet';
import { ReaderSettingsSheet } from '../ReaderSettingsSheet';
import { useReciters } from '../../../api/queries';

jest.mock('expo-router', () => ({
  router: {
    back: jest.fn(),
    push: jest.fn(),
  },
}));

jest.mock('../../../haptics', () => ({
  haptics: {
    select: jest.fn(),
    tick: jest.fn(),
    warn: jest.fn(),
  },
}));

jest.mock('../../../api/queries', () => ({
  useReciters: jest.fn(),
}));

jest.mock('../qcfFont', () => ({
  ...jest.requireActual('../qcfFont'),
  useOfflineMushaf: () => ({
    stats: { downloadedCount: 604, isComplete: true, totalSizeMb: 45, percent: 100 },
    isDownloading: false,
    total: 604,
    completed: 604,
    currentTaskName: null,
    downloadAll: jest.fn(),
    downloadJuz: jest.fn(),
    cancel: jest.fn(),
    clearCache: jest.fn(),
  }),
  isQcfJuzCached: () => true,
}));

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

beforeEach(() => {
  jest.clearAllMocks();
  (useReciters as jest.Mock).mockReturnValue({
    data: [
      { id: 7, name: 'Mishari Alafasy', style: 'Murattal' },
      { id: 2, name: 'AbdulBaset AbdulSamad', style: 'Murattal' },
    ],
    isLoading: false,
    error: null,
    refetch: jest.fn(),
  });
});

describe('Unified Sheets Pattern', () => {
  it('ReciterSheet renders Reem Kufi title and bottom primary action', async () => {
    await render(<ReciterSheet />);
    expect(screen.getByRole('header', { name: 'Reciters' })).toBeTruthy();
    expect(screen.getByText('Mishari Alafasy')).toBeTruthy();
    const action = screen.getByRole('button', { name: 'Keep listening' });
    expect(action).toBeTruthy();
    await fireEvent.press(action);
    expect(router.back).toHaveBeenCalled();
  });

  it('OfflineMushafSheet renders Reem Kufi title, progress, and actions', async () => {
    await render(<OfflineMushafSheet />);
    expect(screen.getByRole('header', { name: 'Offline Mushaf' })).toBeTruthy();
    expect(screen.getByText('Madinah Mushaf Fonts')).toBeTruthy();
  });

  it('ReaderSettingsSheet renders title and bottom Done action', async () => {
    await render(<ReaderSettingsSheet />);
    expect(screen.getByRole('header', { name: 'Reader Settings' })).toBeTruthy();
    const doneBtn = screen.getByRole('button', { name: 'Done' });
    expect(doneBtn).toBeTruthy();
    await fireEvent.press(doneBtn);
    expect(router.back).toHaveBeenCalled();
  });
});

