// Safe access to the local "JariyaUI" module (modules/jariya-ui, iOS only). Its SwiftUI views
// exist only in a dev build made after the module was added; everywhere else (Expo Go, older
// builds, Android, jest) hasJariyaUI() is false and callers draw the React Native fallback.
import { requireNativeView } from 'expo';
import { requireOptionalNativeModule } from 'expo-modules-core';
import type { ComponentType } from 'react';
import { Platform } from 'react-native';

let available: boolean | null = null;

export function hasJariyaUI(): boolean {
  if (available === null) {
    try {
      available = Platform.OS === 'ios' && requireOptionalNativeModule('JariyaUI') != null;
    } catch {
      available = false;
    }
  }
  return available;
}

/**
 * Whether Apple can recognise speech in this language on the phone itself, never on its
 * servers. False wherever the build lacks the check (Expo Go, builds before it, Android).
 */
export function recognisesOnDevice(locale: string): boolean {
  if (!hasJariyaUI()) return false;
  try {
    const check = requireOptionalNativeModule<{ recognisesOnDevice?: (l: string) => boolean }>('JariyaUI')
      ?.recognisesOnDevice;
    return typeof check === 'function' && check(locale) === true;
  } catch {
    return false;
  }
}

/**
 * The first variant of `language` Apple can recognise on the device, `preferred` first,
 * e.g. 'ar-AE' on an iPad that holds Arabic only for the Emirates. Null when there is none,
 * or the build lacks the check (then only `preferred` is asked about).
 */
export function onDeviceLocale(language: string, preferred: string): string | null {
  if (!hasJariyaUI()) return null;
  try {
    const find = requireOptionalNativeModule<{ onDeviceLocale?: (l: string, p: string) => string | null }>('JariyaUI')
      ?.onDeviceLocale;
    if (typeof find === 'function') {
      const found = find(language, preferred);
      return typeof found === 'string' && found.length > 0 ? found : null;
    }
    return recognisesOnDevice(preferred) ? preferred : null;
  } catch {
    return null;
  }
}

export interface KhatmahRingNativeProps {
  juz: number[];
  size: number;
  gold: string;
  goldDeep: string;
  track: string;
  ink: string;
  muted: string;
  title: string;
  caption: string;
  label: string;
  reduceMotion: boolean;
  testID?: string;
}

let ring: ComponentType<KhatmahRingNativeProps> | null = null;

/** The native SwiftUI khatmah ring, or null when this build does not include it. */
export function khatmahRingView(): ComponentType<KhatmahRingNativeProps> | null {
  if (!hasJariyaUI()) return null;
  ring ??= requireNativeView<KhatmahRingNativeProps>('JariyaUI', 'KhatmahRingView');
  return ring;
}
