// Voice commands run only where the phone itself can recognise the speech. The speech library
// silently falls back to Apple's or Google's servers when on-device recognition is missing, so
// the sheet asks here first and does not start otherwise.
import { speechOnDevice } from '../../native/jariyaUI';

export const VOICE_COMMAND_LANG = 'en-US';

interface SpeechCheck {
  supportsOnDeviceRecognition(): boolean;
}

export function voiceCommandsOnDevice(
  speech: SpeechCheck | null | undefined,
  platform: { OS: string; Version: string | number },
): boolean {
  try {
    if (platform.OS === 'ios') return speechOnDevice(VOICE_COMMAND_LANG);
    // Below Android 13 the library uses the network recogniser whatever it is asked.
    if (platform.OS === 'android') {
      return Number(platform.Version) >= 33 && speech?.supportsOnDeviceRecognition() === true;
    }
  } catch {
    return false;
  }
  return false;
}
