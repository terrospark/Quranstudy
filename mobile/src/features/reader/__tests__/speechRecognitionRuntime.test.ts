import { loadSpeechRecognitionRuntime } from '../speechRecognitionRuntime';

jest.mock('expo-speech-recognition', () => {
  throw new Error('Native speech recognition is unavailable in Expo Go');
});

describe('loadSpeechRecognitionRuntime', () => {
  it('returns null when Expo Go does not provide the native module', () => {
    expect(loadSpeechRecognitionRuntime()).toBeNull();
  });
});
