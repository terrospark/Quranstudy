import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from '../../../navigation/router';
import { useChildDevice } from '../../../state/childDevice';
import { useWelcome } from '../../../state/welcome';
import { useReaderSettings } from '../../reader/readerSettings';
import { MakeItYoursCard } from '../MakeItYoursCard';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../../navigation/router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn() } }));
jest.mock('../../reader/useVerse', () => ({ useVerse: () => ({ verse: null }) }));

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  useChildDevice.setState({ learnerId: null });
  useWelcome.setState({ fresh: true, lookDismissed: false });
  useReaderSettings.getState().setShowTranslation(true);
  useReaderSettings.getState().setWordLine('meaning');
});

describe('MakeItYoursCard', () => {
  it('is shown after the first finished day with plain wording', async () => {
    await render(<MakeItYoursCard dayCompleted />);
    expect(screen.getByTestId('make-it-yours')).toBeTruthy();
    expect(screen.getByText('Make it yours')).toBeTruthy();
    expect(screen.getByText('Choose how the Quran, translation and word help look for you.')).toBeTruthy();
  });

  it('is hidden while the day is open, on a child device, and when not fresh', async () => {
    const { rerender } = await render(<MakeItYoursCard dayCompleted={false} />);
    expect(screen.queryByTestId('make-it-yours')).toBeNull();
    useChildDevice.setState({ learnerId: 'c1' });
    await rerender(<MakeItYoursCard dayCompleted />);
    expect(screen.queryByTestId('make-it-yours')).toBeNull();
    useChildDevice.setState({ learnerId: null });
    useWelcome.setState({ fresh: false });
    await rerender(<MakeItYoursCard dayCompleted />);
    expect(screen.queryByTestId('make-it-yours')).toBeNull();
  });

  it('shows to a guest at once, with no portion to finish', async () => {
    await render(<MakeItYoursCard dayCompleted={false} hasLearner={false} />);
    expect(screen.getByTestId('make-it-yours')).toBeTruthy();
  });

  it('Done hides the card and records the dismissal', async () => {
    await render(<MakeItYoursCard dayCompleted />);
    await fireEvent.press(screen.getByTestId('make-it-yours-done'));
    expect(useWelcome.getState().lookDismissed).toBe(true);
    expect(screen.queryByTestId('make-it-yours')).toBeNull();
  });

  it('the switches change the reader settings, and meanings and sounds stay exclusive', async () => {
    await render(<MakeItYoursCard dayCompleted />);
    await fireEvent(screen.getByTestId('make-it-yours-translation'), 'valueChange', false);
    expect(useReaderSettings.getState().showTranslation).toBe(false);

    await fireEvent(screen.getByTestId('make-it-yours-translit'), 'valueChange', true);
    expect(useReaderSettings.getState().showTransliteration).toBe(true);
    expect(useReaderSettings.getState().showWordMeanings).toBe(false);

    await fireEvent(screen.getByTestId('make-it-yours-meanings'), 'valueChange', true);
    expect(useReaderSettings.getState().showWordMeanings).toBe(true);
    expect(useReaderSettings.getState().showTransliteration).toBe(false);
  });

  it('More in Customise opens the customise screen', async () => {
    await render(<MakeItYoursCard dayCompleted />);
    await fireEvent.press(screen.getByTestId('make-it-yours-more'));
    expect(router.push).toHaveBeenCalledWith('/customize');
  });
});
