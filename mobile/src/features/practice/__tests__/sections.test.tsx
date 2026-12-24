import { fireEvent, render, screen } from '@testing-library/react-native';
import { PracticeRows } from '../PracticeSections';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('PracticeRows', () => {
  it('shows text coverage and navigates every row', async () => {
    const onWords = jest.fn();
    const onAudio = jest.fn();
    const onReview = jest.fn();
    const onWordsBySurah = jest.fn();
    const onWordPath = jest.fn();
    await render(<PracticeRows summary={{ mastered: 3, learning: 2, remaining: 5, total: 10, due: 0, coverage: { mastered: 0.3, learning: 0.1 } }} dueCount={0} onQuick={jest.fn()} onWords={onWords} onAudio={onAudio} onReview={onReview} onWordsBySurah={onWordsBySurah} onWordPath={onWordPath} />);
    expect(screen.getByText("5 of 10 known · 40% of the Qur’an’s words")).toBeTruthy();
    expect(screen.getByLabelText('All words, 5 of 10 known · 40% of the Qur’an’s words')).toBeTruthy();
    expect(screen.getByLabelText('Qur’an word coverage: 30% mastered, 10% learning, 60% new')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('All words, 5 of 10 known · 40% of the Qur’an’s words'));
    expect(onWords).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Audio questions' }));
    expect(onAudio).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Review and strengthen' }));
    expect(onReview).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: /^Words by surah,/ }));
    expect(onWordsBySurah).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: /Word path,/ }));
    expect(onWordPath).toHaveBeenCalled();
  });

  it('shows a due count under Review and strengthen only when something is due', async () => {
    const { rerender } = await render(
      <PracticeRows summary={{ mastered: 0, learning: 0, remaining: 1000, total: 1000, due: 3, coverage: { mastered: 0, learning: 0 } }} dueCount={3} onQuick={jest.fn()} onWords={jest.fn()} onAudio={jest.fn()} onReview={jest.fn()} onWordsBySurah={jest.fn()} onWordPath={jest.fn()} />,
    );
    expect(screen.getByRole('button', { name: 'Review and strengthen, 3 due' })).toBeTruthy();
    await rerender(
      <PracticeRows summary={{ mastered: 0, learning: 0, remaining: 1000, total: 1000, due: 0, coverage: { mastered: 0, learning: 0 } }} dueCount={0} onQuick={jest.fn()} onWords={jest.fn()} onAudio={jest.fn()} onReview={jest.fn()} onWordsBySurah={jest.fn()} onWordPath={jest.fn()} />,
    );
    expect(screen.getByRole('button', { name: 'Review and strengthen' })).toBeTruthy();
  });

  it('shows no word count while it is unknown', async () => {
    await render(<PracticeRows summary={undefined} dueCount={0} onQuick={jest.fn()} onWords={jest.fn()} onAudio={jest.fn()} onReview={jest.fn()} onWordsBySurah={jest.fn()} onWordPath={jest.fn()} />);
    expect(screen.getByLabelText('All words')).toBeTruthy();
    expect(screen.queryByText(/\d+ of \d+ known/)).toBeNull();
  });
});
