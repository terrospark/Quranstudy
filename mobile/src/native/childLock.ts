// Whether the child lock (Quran Lock on a Child Device's iPhone, ADR 0027) can run here:
// the iOS build has the QuranSelfLock module (same module as the Self-lock) and the flag is on.
// Safe to import everywhere; never throws.
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { config } from '../config';

export function isChildLockAvailable(): boolean {
  if (Platform.OS !== 'ios' || !config.quranLockChildEnabled) return false;
  try {
    return requireOptionalNativeModule<{ isSupported(): boolean }>('QuranSelfLock')?.isSupported() === true;
  } catch {
    return false;
  }
}
