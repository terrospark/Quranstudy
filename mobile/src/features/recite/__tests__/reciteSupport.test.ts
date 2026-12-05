import { Platform } from 'react-native';
import { loadSpeechRecognitionRuntime } from '../../reader/speechRecognitionRuntime';
import { recognisesOnDevice } from '../../../native/jariyaUI';
import { RECITE_LOCALE, reciteSupport } from '../reciteSupport';

jest.mock('../../reader/speechRecognitionRuntime', () => ({ loadSpeechRecognitionRuntime: jest.fn() }));
jest.mock('../../../native/jariyaUI', () => ({ recognisesOnDevice: jest.fn() }));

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

// The speech module's own on-device check asks about the phone's language, not Arabic, and
// an iPhone lists every language as installed, so on iOS only Jariya's native check counts.
describe('on an iPhone', () => {
  const arabicOnDevice = (yes: boolean | ((l: string) => boolean)) =>
    (recognisesOnDevice as jest.Mock).mockImplementation(typeof yes === 'function' ? yes : () => yes);
  beforeEach(() => onPhone('ios', 26));

  it('is ready when Apple can recognise Arabic on the device', async () => {
    given(moduleWith({ supportsOnDeviceRecognition: () => false }));
    arabicOnDevice((l) => l === 'ar-SA');
    await expect(reciteSupport()).resolves.toBe('ready');
  });

  it('is unavailable when Arabic would go to Apple\'s servers, even if the module says yes', async () => {
    given(moduleWith());
    arabicOnDevice(false);
    await expect(reciteSupport()).resolves.toBe('unavailable');
  });

  it('is unavailable when the phone has no speech recognition', async () => {
    given(moduleWith({ isRecognitionAvailable: () => false }));
    arabicOnDevice(true);
    await expect(reciteSupport()).resolves.toBe('unavailable');
  });

  it('is unavailable where the speech module is absent', async () => {
    given(null);
    arabicOnDevice(true);
    await expect(reciteSupport()).resolves.toBe('unavailable');
  });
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
