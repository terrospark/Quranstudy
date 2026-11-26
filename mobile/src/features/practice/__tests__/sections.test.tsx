import { fireEvent, render, screen } from '@testing-library/react-native';
import { PracticeRows, VocabHeader } from '../PracticeSections';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('VocabHeader', () => {
  it('leaves the word count to the Words card and offers Custom and Quick practice', async () => {
    const onCustom = jest.fn();
    const onQuick = jest.fn();
    await render(
      <VocabHeader
        summary={{ mastered: 47, learning: 10, remaining: 943, total: 1000, due: 3, coverage: { mastered: 0.4, learning: 0.2 } }}
        error={null}
        onRetry={jest.fn()}
        onCustom={onCustom}
        onQuick={onQuick}
      />,
    );
    expect(screen.queryByText(/Qur’an covered/)).toBeNull();
    expect(screen.queryByText(/mastered ·/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Custom practice' }));
    expect(onCustom).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Quick practice' }));
    expect(onQuick).toHaveBeenCalled();
  });

  it('shows a loading placeholder with no summary and no error', async () => {
    await render(<VocabHeader summary={undefined} error={null} onRetry={jest.fn()} onCustom={jest.fn()} onQuick={jest.fn()} />);
    expect(screen.getByLabelText('Loading')).toBeTruthy();
    expect(screen.queryByText(/%/)).toBeNull();
  });

  it('shows an error with retry when the summary fails', async () => {
    const onRetry = jest.fn();
    await render(
      <VocabHeader summary={undefined} error={new Error('Offline')} onRetry={onRetry} onCustom={jest.fn()} onQuick={jest.fn()} />,
    );
    expect(screen.getByText("Couldn't load practice. Check your connection.")).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalled();
  });

  it('invites a new learner to start instead of showing zeros', async () => {
    await render(
      <VocabHeader
        summary={{ mastered: 0, learning: 0, remaining: 4738, total: 4738, due: 0, coverage: { mastered: 0, learning: 0 } }}
        error={null}
        onRetry={jest.fn()}
        onCustom={jest.fn()}
        onQuick={jest.fn()}
      />,
    );
    expect(screen.queryByText(/0\.00%/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Open the reader' })).toBeTruthy();
  });
});

describe('PracticeRows', () => {
  it('shows text coverage and navigates every row', async () => {
    const onWords = jest.fn();
    const onAudio = jest.fn();
    const onReview = jest.fn();
    const onWordsBySurah = jest.fn();
    const onWordPath = jest.fn();
    await render(<PracticeRows summary={{ mastered: 3, learning: 2, remaining: 5, total: 10, due: 0, coverage: { mastered: 0.3, learning: 0.1 } }} dueCount={0} onWords={onWords} onAudio={onAudio} onReview={onReview} onWordsBySurah={onWordsBySurah} onWordPath={onWordPath} />);
    expect(screen.getByText("5 of 10 known · 40% of the Qur’an’s words")).toBeTruthy();
    expect(screen.getByLabelText('Words, 5 of 10 known · 40% of the Qur’an’s words')).toBeTruthy();
    expect(screen.getByLabelText('Qur’an word coverage: 30% mastered, 10% learning, 60% new')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Words, 5 of 10 known · 40% of the Qur’an’s words'));
    expect(onWords).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Audio questions' }));
    expect(onAudio).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Review and strengthen' }));
    expect(onReview).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Words by surah' }));
    expect(onWordsBySurah).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: /Word path,/ }));
    expect(onWordPath).toHaveBeenCalled();
  });

  it('shows a due count under Review and strengthen only when something is due', async () => {
    const { rerender } = await render(
      <PracticeRows summary={{ mastered: 0, learning: 0, remaining: 1000, total: 1000, due: 3, coverage: { mastered: 0, learning: 0 } }} dueCount={3} onWords={jest.fn()} onAudio={jest.fn()} onReview={jest.fn()} onWordsBySurah={jest.fn()} onWordPath={jest.fn()} />,
    );
    expect(screen.getByRole('button', { name: 'Review and strengthen, 3 due' })).toBeTruthy();
    await rerender(
      <PracticeRows summary={{ mastered: 0, learning: 0, remaining: 1000, total: 1000, due: 0, coverage: { mastered: 0, learning: 0 } }} dueCount={0} onWords={jest.fn()} onAudio={jest.fn()} onReview={jest.fn()} onWordsBySurah={jest.fn()} onWordPath={jest.fn()} />,
    );
    expect(screen.getByRole('button', { name: 'Review and strengthen' })).toBeTruthy();
  });

  it('shows no word count while it is unknown', async () => {
    await render(<PracticeRows summary={undefined} dueCount={0} onWords={jest.fn()} onAudio={jest.fn()} onReview={jest.fn()} onWordsBySurah={jest.fn()} onWordPath={jest.fn()} />);
    expect(screen.getByLabelText('Words')).toBeTruthy();
    expect(screen.queryByText(/\d+ of \d+ known/)).toBeNull();
  });
});
