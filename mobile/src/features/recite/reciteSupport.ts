import { Platform } from 'react-native';
import { loadSpeechRecognitionRuntime } from '../reader/speechRecognitionRuntime';

/** Arabic as the phone's recogniser names it. */
export const RECITE_LOCALE = 'ar-SA';

export type ReciteSupport = 'ready' | 'needs-download' | 'unavailable';

/**
 * Whether this phone can follow Arabic recitation without sending audio anywhere. Anything
 * short of a clear yes keeps recognition off.
 */
export async function reciteSupport(): Promise<ReciteSupport> {
  try {
    const speech = loadSpeechRecognitionRuntime()?.ExpoSpeechRecognitionModule;
    if (!speech) return 'unavailable';
    if (!speech.isRecognitionAvailable() || !speech.supportsOnDeviceRecognition()) return 'unavailable';
    const { installedLocales } = await speech.getSupportedLocales({});
    if (installedLocales.some((l) => l.toLowerCase().startsWith('ar'))) return 'ready';
    // Only Android can fetch a language for offline use.
    return Platform.OS === 'android' ? 'needs-download' : 'unavailable';
  } catch {
    return 'unavailable';
  }
}
