import { fireEvent, render, screen } from '@testing-library/react-native';
import { useChapters } from '../../../api/queries';
import { SurahInfoSheet } from '../SurahInfoSheet';
import { useStartPortionHere } from '../../river/useStartPortionHere';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../../api/queries', () => ({ useChapters: jest.fn() }));
jest.mock('../../river/useStartPortionHere', () => ({ useStartPortionHere: jest.fn(() => null) }));

describe('SurahInfoSheet', () => {
  it('shows a readable error with Retry wired to refetch', async () => {
    const refetch = jest.fn();
    (useChapters as jest.Mock).mockReturnValue({ data: undefined, error: new Error('network down'), refetch });
    await render(<SurahInfoSheet chapterId={1} />);
    expect(screen.getByText("Couldn't load surah information. Check your connection.")).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('offers to start the Daily Portion at this surah', async () => {
    const start = jest.fn();
    (useChapters as jest.Mock).mockReturnValue({
      data: [{ id: 78, nameSimple: 'An-Naba', nameArabic: 'النبأ', translatedName: 'The Tidings', versesCount: 40, revelationPlace: 'makkah' }],
      error: null,
      refetch: jest.fn(),
    });
    (useStartPortionHere as jest.Mock).mockReturnValue({ label: 'Start my Daily Portion here', done: false, start });
    await render(<SurahInfoSheet chapterId={78} />);
    expect(useStartPortionHere).toHaveBeenCalledWith(78);
    await fireEvent.press(screen.getByRole('button', { name: 'Start my Daily Portion here' }));
    expect(start).toHaveBeenCalledTimes(1);
  });
});
