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
const version = Object.getOwnPropertyDescriptor(Platform, 'Version');
const onPhone = (name: typeof Platform.OS, v: number) => {
  Platform.OS = name;
  Object.defineProperty(Platform, 'Version', { configurable: true, get: () => v });
};
beforeEach(() => onPhone('android', 34));
afterEach(() => {
  Platform.OS = os;
  if (version) Object.defineProperty(Platform, 'Version', version);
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
  given(moduleWith({ getSupportedLocales: async () => ({ locales: ['ar-SA', 'en-US'], installedLocales: ['en-US'] }) }));
  await expect(reciteSupport()).resolves.toBe('needs-download');
});

// An iPhone reports every supported language as installed and checks on-device support for the
// phone's own language, not Arabic, so it can never show that Arabic stays on the device.
it('is unavailable on an iPhone even when it reports Arabic as installed', async () => {
  onPhone('ios', 26);
  given(moduleWith());
  await expect(reciteSupport()).resolves.toBe('unavailable');
});

it('is unavailable on Android 12, which cannot say which languages it holds', async () => {
  onPhone('android', 32);
  given(moduleWith({ getSupportedLocales: async () => ({ locales: [], installedLocales: [] }) }));
  await expect(reciteSupport()).resolves.toBe('unavailable');
});

it('accepts any installed Arabic, whatever the country', async () => {
  given(moduleWith({ getSupportedLocales: async () => ({ locales: [], installedLocales: ['ar-EG'] }) }));
  await expect(reciteSupport()).resolves.toBe('ready');
});
