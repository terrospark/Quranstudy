import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { VoiceCommandSheet } from '../VoiceCommandSheet';
import { voiceCommandsOnDevice } from '../voiceOnDevice';

jest.mock('../voiceOnDevice', () => ({
  VOICE_COMMAND_LANG: 'en-US',
  voiceCommandsOnDevice: jest.fn(() => true),
}));

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const speechModule = ExpoSpeechRecognitionModule as unknown as {
  requestPermissionsAsync: jest.Mock<Promise<{ granted: boolean }>>;
  start: jest.Mock;
  abort: jest.Mock;
};

describe('VoiceCommandSheet', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (voiceCommandsOnDevice as jest.Mock).mockReturnValue(true);
    // A test below leaves the permission pending; every other test is granted it.
    speechModule.requestPermissionsAsync.mockResolvedValue({ granted: true });
  });

  const NOT_ON_DEVICE = "Voice commands need on-device speech recognition, which this device doesn't offer.";

  it('says up front, with no microphone button, when the phone cannot recognise speech itself', async () => {
    (voiceCommandsOnDevice as jest.Mock).mockReturnValue(false);
    await render(<VoiceCommandSheet onClose={jest.fn()} interpret={() => null} />);

    expect(screen.getByText(NOT_ON_DEVICE)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Start voice command' })).toBeNull();
    expect(speechModule.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(speechModule.start).not.toHaveBeenCalled();
  });

  it('shows the normal help and the microphone when on-device recognition is available', async () => {
    await render(<VoiceCommandSheet onClose={jest.fn()} interpret={() => null} />);

    expect(screen.queryByText(NOT_ON_DEVICE)).toBeNull();
    expect(screen.getByRole('button', { name: 'Start voice command' })).toBeTruthy();
  });

  it('names the missing offline English speech, and keeps the generic message for other errors', async () => {
    await render(<VoiceCommandSheet onClose={jest.fn()} interpret={() => null} />);
    const handler = (useSpeechRecognitionEvent as jest.Mock).mock.calls.find(([name]) => name === 'error')![1];

    await act(async () => handler({ error: 'language-not-supported' }));
    expect(
      screen.getByText("This phone's offline English speech isn't installed. You can add it in the phone's speech settings."),
    ).toBeTruthy();

    await act(async () => handler({ error: 'network' }));
    expect(screen.getByText('Speech recognition could not complete. Please try again.')).toBeTruthy();
  });

  it('uses English one-shot recognition without persisting audio', async () => {
    await render(<VoiceCommandSheet onClose={jest.fn()} interpret={() => null} />);

    fireEvent.press(screen.getByRole('button', { name: 'Start voice command' }));

    await waitFor(() => {
      expect(speechModule.start).toHaveBeenCalledWith({
        lang: 'en-US',
        interimResults: true,
        continuous: false,
        requiresOnDeviceRecognition: true,
        recordingOptions: { persist: false },
        maxAlternatives: 5,
      });
    });
  });

  describe('hearing a command', () => {
    const result = () => (useSpeechRecognitionEvent as jest.Mock).mock.calls.filter(([name]) => name === 'result').at(-1)![1];
    const start = async (props: Partial<React.ComponentProps<typeof VoiceCommandSheet>> = {}) => {
      const onClose = jest.fn();
      await render(<VoiceCommandSheet onClose={onClose} interpret={() => null} {...props} />);
      fireEvent.press(screen.getByRole('button', { name: 'Start voice command' }));
      await waitFor(() => expect(speechModule.start).toHaveBeenCalled());
      return onClose;
    };
    const understood = (label: string, run: () => string | null = jest.fn(() => null), settleMs = 700) => ({ label, settleMs, run });

    // Real timers with short waits: fake timers leave React's act unflushed in this suite.
    const wait = (ms: number) => act(() => new Promise<void>((done) => setTimeout(done, ms)));

    it('tells the recogniser the words to expect', async () => {
      await start({ vocabulary: ['ayah', 'Al Kahf'] });
      expect(speechModule.start).toHaveBeenCalledWith(expect.objectContaining({ contextualStrings: ['ayah', 'Al Kahf'] }));
    });

    it('reads every guess, not only the first, and runs the command once it is final', async () => {
      const run = jest.fn(() => null);
      const interpret = jest.fn((heard: readonly string[]) => (heard.includes('surah kahf') ? understood('Surah Al-Kahf', run) : null));
      const onClose = await start({ interpret });
      await act(async () => result()({ results: [{ transcript: 'sarah calf' }, { transcript: 'surah kahf' }], isFinal: true }));
      expect(interpret).toHaveBeenCalledWith(['sarah calf', 'surah kahf']);
      expect(run).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalled();
    });

    it('acts on a guess that has held while the phone still listens, and only once', async () => {
      const run = jest.fn(() => null);
      const onClose = await start({ interpret: () => understood('Pause', run, 60) });
      await act(async () => result()({ results: [{ transcript: 'pause' }], isFinal: false }));
      expect(screen.getByText('Pause')).toBeTruthy();
      expect(run).not.toHaveBeenCalled();
      await wait(100);
      expect(run).toHaveBeenCalledTimes(1);
      expect(speechModule.abort).toHaveBeenCalled();
      expect(onClose).toHaveBeenCalled();
      await act(async () => result()({ results: [{ transcript: 'pause' }], isFinal: true }));
      expect(run).toHaveBeenCalledTimes(1);
    });

    it('waits again when the guess grows before it has held', async () => {
      const runShort = jest.fn(() => null);
      const runLong = jest.fn(() => null);
      await start({
        interpret: (heard) => (heard[0] === 'surah al' ? understood('Surah Al-Ala', runShort, 150) : understood('Surah Al-Kahf', runLong, 150)),
      });
      await act(async () => result()({ results: [{ transcript: 'surah al' }], isFinal: false }));
      await wait(90);
      await act(async () => result()({ results: [{ transcript: 'surah al kahf' }], isFinal: false }));
      await wait(90);
      expect(runShort).not.toHaveBeenCalled();
      expect(runLong).not.toHaveBeenCalled();
      await waitFor(() => expect(runLong).toHaveBeenCalledTimes(1));
      expect(runShort).not.toHaveBeenCalled();
    });

    it('says why when the command could not be done, and stays open', async () => {
      const onClose = await start({ interpret: () => understood('Next ayah', jest.fn(() => 'There is no ayah that way.')) });
      await act(async () => result()({ results: [{ transcript: 'next ayah' }], isFinal: true }));
      expect(screen.getByText('There is no ayah that way.')).toBeTruthy();
      expect(onClose).not.toHaveBeenCalled();
    });

    it('offers another try when nothing was understood', async () => {
      await start();
      await act(async () => result()({ results: [{ transcript: 'make me a sandwich' }], isFinal: true }));
      expect(screen.getByText('Sorry, I did not catch that')).toBeTruthy();
    });
  });

  it('does not start recognition if the sheet closes while permission is pending', async () => {
    let resolvePermission!: (result: { granted: boolean }) => void;
    speechModule.requestPermissionsAsync.mockReturnValue(
      new Promise((resolve) => {
        resolvePermission = resolve;
      }),
    );
    const onClose = jest.fn();
    const view = await render(<VoiceCommandSheet onClose={onClose} interpret={() => null} />);

    fireEvent.press(screen.getByRole('button', { name: 'Start voice command' }));
    fireEvent.press(screen.getByRole('button', { name: 'Close voice commands' }));
    await view.unmount();
    await act(async () => resolvePermission({ granted: true }));

    expect(speechModule.start).not.toHaveBeenCalled();
  });
});
