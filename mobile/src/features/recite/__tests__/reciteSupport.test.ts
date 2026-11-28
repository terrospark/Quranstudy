import { Platform } from 'react-native';
import { loadSpeechRecognitionRuntime } from '../../reader/speechRecognitionRuntime';
import { RECITE_LOCALE, reciteSupport } from '../reciteSupport';

jest.mock('../../reader/speechRecognitionRuntime', () => ({ loadSpeechRecognitionRuntime: jest.fn() }));

const moduleWith = (over: object = {}) => ({
  ExpoSpeechRecognitionModule: {
    isRecognitionAvailable: () => true,
    supportsOnDeviceRecognition: () => true,
    getSupportedLocales: async () => ({ locales: ['ar-SA', 'en-US'], installedLocales: ['ar-SA', 'en-US'] }),
    ...over,
  },
});
const given = (runtime: object | null) => (loadSpeechRecognitionRuntime as jest.Mock).mockReturnValue(runtime);
const os = Platform.OS;
afterEach(() => {
  Platform.OS = os;
});

it('recognises Arabic as spoken in Saudi Arabia', () => {
  expect(RECITE_LOCALE).toBe('ar-SA');
});

it('is ready when the phone recognises Arabic on the device', async () => {
  given(moduleWith());
  await expect(reciteSupport()).resolves.toBe('ready');
});

it('is unavailable where the speech module is absent, as in Expo Go', async () => {
  given(null);
  await expect(reciteSupport()).resolves.toBe('unavailable');
});

it('is unavailable when the phone has no speech recognition', async () => {
  given(moduleWith({ isRecognitionAvailable: () => false }));
  await expect(reciteSupport()).resolves.toBe('unavailable');
});

it('is unavailable when the phone cannot recognise speech on the device', async () => {
  given(moduleWith({ supportsOnDeviceRecognition: () => false }));
  await expect(reciteSupport()).resolves.toBe('unavailable');
});

it.each(['isRecognitionAvailable', 'supportsOnDeviceRecognition', 'getSupportedLocales'])(
  'is unavailable when %s throws',
  async (name) => {
    given(moduleWith({ [name]: () => { throw new Error('package_not_found'); } }));
    await expect(reciteSupport()).resolves.toBe('unavailable');
  },
);

it('asks for a download on Android when Arabic is not installed', async () => {
  Platform.OS = 'android';
  given(moduleWith({ getSupportedLocales: async () => ({ locales: ['ar-SA', 'en-US'], installedLocales: ['en-US'] }) }));
  await expect(reciteSupport()).resolves.toBe('needs-download');
});

it('is unavailable on an iPhone without Arabic on the device, where nothing can be downloaded', async () => {
  Platform.OS = 'ios';
  given(moduleWith({ getSupportedLocales: async () => ({ locales: ['ar-SA'], installedLocales: ['en-US'] }) }));
  await expect(reciteSupport()).resolves.toBe('unavailable');
});

it('accepts any installed Arabic, whatever the country', async () => {
  given(moduleWith({ getSupportedLocales: async () => ({ locales: [], installedLocales: ['ar-EG'] }) }));
  await expect(reciteSupport()).resolves.toBe('ready');
});
