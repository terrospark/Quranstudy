import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import { VoiceCommandSheet } from '../VoiceCommandSheet';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const speechModule = ExpoSpeechRecognitionModule as unknown as {
  requestPermissionsAsync: jest.Mock<Promise<{ granted: boolean }>>;
  start: jest.Mock;
};

describe('VoiceCommandSheet', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('uses English one-shot recognition without persisting audio', async () => {
    await render(<VoiceCommandSheet onClose={jest.fn()} onCommand={() => null} />);

    fireEvent.press(screen.getByRole('button', { name: 'Start voice command' }));

    await waitFor(() => {
      expect(speechModule.start).toHaveBeenCalledWith({
        lang: 'en-US',
        interimResults: true,
        continuous: false,
        recordingOptions: { persist: false },
      });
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
    const view = await render(<VoiceCommandSheet onClose={onClose} onCommand={() => null} />);

    fireEvent.press(screen.getByRole('button', { name: 'Start voice command' }));
    fireEvent.press(screen.getByRole('button', { name: 'Close voice commands' }));
    await view.unmount();
    await act(async () => resolvePermission({ granted: true }));

    expect(speechModule.start).not.toHaveBeenCalled();
  });
});
