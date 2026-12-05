import { Platform } from 'react-native';
import { loadSpeechRecognitionRuntime } from '../../reader/speechRecognitionRuntime';
import { onDeviceLocale, recognisesOnDevice } from '../../../native/jariyaUI';
import { noteReciteError, reciteDiagnostics } from '../reciteDiagnostics';

jest.mock('expo-updates', () => ({ updateId: '145e8fcb-8936-4d45-a914-3ec67c4109b5' }));
jest.mock('../../reader/speechRecognitionRuntime', () => ({ loadSpeechRecognitionRuntime: jest.fn() }));
jest.mock('../../../native/jariyaUI', () => ({ onDeviceLocale: jest.fn(), recognisesOnDevice: jest.fn() }));

const setOS = (os: string) => Object.defineProperty(Platform, 'OS', { value: os, configurable: true });

it('says nothing off iOS', () => {
  setOS('android');
  expect(reciteDiagnostics()).toBeNull();
});

it('reports what the iPad says, and the last speech error', () => {
  setOS('ios');
  (loadSpeechRecognitionRuntime as jest.Mock).mockReturnValue({
    ExpoSpeechRecognitionModule: { isRecognitionAvailable: () => false, supportsOnDeviceRecognition: () => true },
  });
  (recognisesOnDevice as jest.Mock).mockReturnValue(false);
  (onDeviceLocale as jest.Mock).mockReturnValue(null);
  noteReciteError('service-not-allowed', 'Recognizer is unavailable');
  expect(reciteDiagnostics()).toBe(
    'update 145e8fcb · speech yes · phone lang no/yes · ar-SA on device no · Arabic found none · error service-not-allowed (Recognizer is unavailable)',
  );
});

it('survives a native check that throws', () => {
  setOS('ios');
  (loadSpeechRecognitionRuntime as jest.Mock).mockReturnValue(null);
  (onDeviceLocale as jest.Mock).mockImplementation(() => {
    throw new Error('boom');
  });
  expect(reciteDiagnostics()).toContain('Arabic found threw boom');
});
