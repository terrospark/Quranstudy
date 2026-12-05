import { Platform } from 'react-native';
import { recognisesOnDevice } from '../../native/jariyaUI';
import { loadSpeechRecognitionRuntime } from '../reader/speechRecognitionRuntime';

/** Arabic as the phone's recogniser names it. */
export const RECITE_LOCALE = 'ar-SA';

export type ReciteSupport = 'ready' | 'needs-download' | 'unavailable';

/** Android 13: the first version that can say which languages it holds for offline use. */
const ANDROID_WITH_INSTALLED_LANGUAGES = 33;

/**
 * Whether this phone can follow Arabic recitation without sending audio anywhere. Anything
 * short of a clear yes keeps recognition off.
 *
 * Android 13 and later say which languages they hold. On an iPhone the speech module lists
 * every language as installed and checks the phone's own language rather than Arabic, then
 * quietly uses Apple's servers; so there only Jariya's native check for Arabic counts.
 */
export async function reciteSupport(): Promise<ReciteSupport> {
  try {
    if (Platform.OS === 'ios') {
      const speech = loadSpeechRecognitionRuntime()?.ExpoSpeechRecognitionModule;
      if (!speech?.isRecognitionAvailable()) return 'unavailable';
      return recognisesOnDevice(RECITE_LOCALE) ? 'ready' : 'unavailable';
    }
    if (Platform.OS !== 'android' || Number(Platform.Version) < ANDROID_WITH_INSTALLED_LANGUAGES) return 'unavailable';
    const speech = loadSpeechRecognitionRuntime()?.ExpoSpeechRecognitionModule;
    if (!speech) return 'unavailable';
    if (!speech.isRecognitionAvailable() || !speech.supportsOnDeviceRecognition()) return 'unavailable';
    const { installedLocales } = await speech.getSupportedLocales({});
    if (installedLocales.some((l) => l.toLowerCase().startsWith('ar'))) return 'ready';
    return 'needs-download';
  } catch {
    return 'unavailable';
  }
}
