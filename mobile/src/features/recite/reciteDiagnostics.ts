import { Platform } from 'react-native';
import * as Updates from 'expo-updates';
import { onDeviceLocale, recognisesOnDevice } from '../../native/jariyaUI';
import { loadSpeechRecognitionRuntime } from '../reader/speechRecognitionRuntime';
import { RECITE_LOCALE } from './reciteSupport';

let lastError: string | null = null;

/** The speech engine's last complaint, kept so the blocked card can show it. */
export function noteReciteError(error: string, message?: string): void {
  lastError = message ? `${error} (${message})` : error;
}

const yn = (f: () => unknown): string => {
  try {
    const v = f();
    return v === true ? 'yes' : v === false ? 'no' : v == null ? 'none' : String(v);
  } catch (e) {
    return `threw ${e instanceof Error ? e.message : String(e)}`;
  }
};

/**
 * One line on why recitation is off, for a screenshot: what this iPhone or iPad says about
 * speech and Arabic. Null off iOS. Temporary, while the iPad case is found.
 */
export function reciteDiagnostics(): string | null {
  if (Platform.OS !== 'ios') return null;
  const speech = loadSpeechRecognitionRuntime()?.ExpoSpeechRecognitionModule;
  const parts = [
    `update ${Updates.updateId ? Updates.updateId.slice(0, 8) : 'built-in'}`,
    `speech ${speech ? 'yes' : 'no'}`,
    `phone lang ${yn(() => speech?.isRecognitionAvailable())}/${yn(() => speech?.supportsOnDeviceRecognition())}`,
    `${RECITE_LOCALE} on device ${yn(() => recognisesOnDevice(RECITE_LOCALE))}`,
    `Arabic found ${yn(() => onDeviceLocale('ar', RECITE_LOCALE))}`,
    `error ${lastError ?? 'none'}`,
  ];
  return parts.join(' · ');
}
