import { render, screen, waitFor } from '@testing-library/react-native';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import { VoiceCommandSheet } from '../VoiceCommandSheet';

jest.mock('../voiceOnDevice', () => ({ VOICE_COMMAND_LANG: 'en-US', voiceCommandsOnDevice: () => true }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const speech = ExpoSpeechRecognitionModule as unknown as Record<'start' | 'abort' | 'addListener' | 'setCategoryIOS', jest.Mock>;

it('puts the phone back to playback once listening ends, even when the sheet has closed by then', async () => {
  const view = await render(<VoiceCommandSheet autoStart onClose={jest.fn()} interpret={() => null} />);
  await waitFor(() => expect(speech.start).toHaveBeenCalledTimes(1));
  const ends = speech.addListener.mock.calls.filter(([name]) => name === 'end');
  expect(ends).toHaveLength(1);
  // Not while the microphone runs: the recogniser would take the change for new headphones and start again.
  expect(speech.setCategoryIOS).not.toHaveBeenCalled();

  await view.unmount();
  expect(screen.queryByText('Listening')).toBeNull();
  expect(speech.abort).toHaveBeenCalled();
  expect(speech.setCategoryIOS).not.toHaveBeenCalled();
  ends[0]![1]();
  expect(speech.setCategoryIOS).toHaveBeenCalledWith({ category: 'playback', categoryOptions: [], mode: 'default' });

  // Opening it again does not add a second listener.
  await render(<VoiceCommandSheet autoStart onClose={jest.fn()} interpret={() => null} />);
  await waitFor(() => expect(speech.start).toHaveBeenCalledTimes(2));
  expect(speech.addListener.mock.calls.filter(([name]) => name === 'end')).toHaveLength(1);
});
