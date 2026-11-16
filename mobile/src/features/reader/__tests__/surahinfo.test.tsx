import { fireEvent, render, screen } from '@testing-library/react-native';
import { useChapters } from '../../../api/queries';
import { SurahInfoSheet } from '../SurahInfoSheet';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../../api/queries', () => ({ useChapters: jest.fn() }));

describe('SurahInfoSheet', () => {
  it('shows a readable error with Retry wired to refetch', async () => {
    const refetch = jest.fn();
    (useChapters as jest.Mock).mockReturnValue({ data: undefined, error: new Error('network down'), refetch });
    await render(<SurahInfoSheet chapterId={1} />);
    expect(screen.getByText("Couldn't load surah information. Check your connection.")).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});
