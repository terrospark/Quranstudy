type SpeechRecognitionPackage = typeof import('expo-speech-recognition');

/** Expo Go does not include this native module; keep the rest of the reader usable there. */
export function loadSpeechRecognitionRuntime(): SpeechRecognitionPackage | null {
  try {
    // This must stay lazy/guarded: importing the package directly throws in Expo Go.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-speech-recognition') as SpeechRecognitionPackage;
  } catch {
    return null;
  }
}
