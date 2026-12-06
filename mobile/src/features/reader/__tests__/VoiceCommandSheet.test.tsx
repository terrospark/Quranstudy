import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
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
};

describe('VoiceCommandSheet', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (voiceCommandsOnDevice as jest.Mock).mockReturnValue(true);
  });

  it('does not ask for permission or start when the phone cannot recognise speech itself', async () => {
    (voiceCommandsOnDevice as jest.Mock).mockReturnValue(false);
    await render(<VoiceCommandSheet onClose={jest.fn()} onCommand={() => null} />);

    fireEvent.press(screen.getByRole('button', { name: 'Start voice command' }));

    expect(
      await screen.findByText("Voice commands need on-device speech recognition, which this device doesn't offer."),
    ).toBeTruthy();
    expect(speechModule.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(speechModule.start).not.toHaveBeenCalled();
  });

  it('uses English one-shot recognition without persisting audio', async () => {
    await render(<VoiceCommandSheet onClose={jest.fn()} onCommand={() => null} />);

    fireEvent.press(screen.getByRole('button', { name: 'Start voice command' }));

    await waitFor(() => {
      expect(speechModule.start).toHaveBeenCalledWith({
        lang: 'en-US',
        interimResults: true,
        continuous: false,
        requiresOnDeviceRecognition: true,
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
