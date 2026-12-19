// Safe wrapper around the iOS-only "QuranSelfLock" Expo native module
// (mobile/modules/quran-lock/ios/QuranSelfLockModule.swift): Quran Lock on a
// Learner's own iPhone through Apple Screen Time.
//
// Resolved lazily with requireOptionalNativeModule, so this file is safe to
// import everywhere: in Expo Go, in jest and on Android every call is a no-op
// and isSelfLockAvailable() is false. Nothing here ever throws.
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { config } from '../config';

export type ScreenTimeAuthorization = 'notDetermined' | 'denied' | 'approved';

export interface PickerCopy {
  title: string;
  done: string;
  cancel: string;
}

export interface PickedCounts {
  apps: number;
  categories: number;
  websites: number;
}

/** Copy and colours the shield extensions draw with; keys are listed in the Swift extensions. */
export interface SelfLockConfig {
  enabled: boolean;
  startMinutes: number;
  copy: Record<string, string>;
  colors: Record<string, string>;
  notificationsAllowed: boolean;
}

export interface SelfLockNativeState extends PickedCounts {
  enabled: boolean;
  startMinutes: number;
  lockedNow: boolean;
  doneToday: boolean;
  unlocksLeft: number;
  hasJariya: boolean;
  authorization: ScreenTimeAuthorization;
}

interface QuranSelfLockModule {
  isSupported(): boolean;
  authorizationStatus(): Promise<ScreenTimeAuthorization>;
  requestAuthorization(): Promise<ScreenTimeAuthorization>;
  pickApps(copy: PickerCopy): Promise<PickedCounts | null>;
  pickJariya(copy: PickerCopy): Promise<boolean>;
  configure(c: SelfLockConfig): Promise<void>;
  disable(): Promise<void>;
  markDoneToday(dateKey: string): Promise<void>;
  state(): Promise<SelfLockNativeState>;
  clearAll(): Promise<void>;
}

function mod(): QuranSelfLockModule | null {
  if (Platform.OS !== 'ios') return null;
  try {
    return requireOptionalNativeModule<QuranSelfLockModule>('QuranSelfLock');
  } catch {
    return null;
  }
}

async function call<T>(fn: (m: QuranSelfLockModule) => Promise<T>, fallback: T): Promise<T> {
  const m = mod();
  if (!m) return fallback;
  try {
    return await fn(m);
  } catch {
    return fallback;
  }
}

/** The self-lock can be offered: an iOS build with the module, and the feature flag on. */
export function isSelfLockAvailable(): boolean {
  if (!config.quranLockEnabled) return false;
  try {
    return mod()?.isSupported() === true;
  } catch {
    return false;
  }
}

export const quranSelfLockNative = {
  authorizationStatus: () => call((m) => m.authorizationStatus(), 'notDetermined' as ScreenTimeAuthorization),
  requestAuthorization: () => call((m) => m.requestAuthorization(), 'denied' as ScreenTimeAuthorization),
  pickApps: (copy: PickerCopy) => call((m) => m.pickApps(copy), null as PickedCounts | null),
  pickJariya: (copy: PickerCopy) => call((m) => m.pickJariya(copy), false),
  configure: (c: SelfLockConfig) => call((m) => m.configure(c), undefined),
  disable: () => call((m) => m.disable(), undefined),
  markDoneToday: (dateKey: string) => call((m) => m.markDoneToday(dateKey), undefined),
  state: () => call((m) => m.state(), null as SelfLockNativeState | null),
  clearAll: () => call((m) => m.clearAll(), undefined),
};
