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

/** Whose permission to ask for: the phone's owner (Self-lock, Soft lock) or a child (Firm lock). */
export type AuthorizationMember = 'individual' | 'child';

/**
 * What asking for permission came to. `not_child`: Apple says the Apple account is not a child
 * account; `conflict`: another app already holds Screen Time; `cancelled`: the Learner backed out.
 */
export type AuthorizationResult = ScreenTimeAuthorization | 'cancelled' | 'not_child' | 'conflict';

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
  /** Absent keeps what the module already stores (the background task has no theme). */
  copy?: Record<string, string>;
  colors?: Record<string, string>;
  notificationsAllowed?: boolean;
  /** 'child' = the Parent's rules copied from the server (ADR 0027). Absent = 'self'. */
  mode?: 'self' | 'child';
  /** Child mode: a Parent Override keeps the apps open until this time (phone clock, ms). */
  openUntilMs?: number | null;
  /** Child mode: when the rules were last fetched from the server (ms); null = never. */
  lastSyncMs?: number | null;
  /** Child mode: the server says today's Daily Portion is done. Never clears an existing mark. */
  doneToday?: boolean;
}

export interface SelfLockNativeState extends PickedCounts {
  enabled: boolean;
  startMinutes: number;
  lockedNow: boolean;
  doneToday: boolean;
  unlocksLeft: number;
  hasJariya: boolean;
  authorization: ScreenTimeAuthorization;
  mode: 'self' | 'child';
  openUntilMs: number | null;
  lastSyncMs: number | null;
  /** Which permission Jariya asked for and was given; null when none (or never recorded). */
  authorizationMember: AuthorizationMember | null;
  /** The last time Apple refused to start a schedule (a wake that never came); null when all worked. */
  scheduleError?: string | null;
}

interface QuranSelfLockModule {
  isSupported(): boolean;
  authorizationStatus(): Promise<ScreenTimeAuthorization>;
  requestAuthorization(member: AuthorizationMember): Promise<AuthorizationResult>;
  giveBackAuthorization(): Promise<boolean>;
  pickApps(copy: PickerCopy): Promise<PickedCounts | null>;
  pickJariya(copy: PickerCopy): Promise<boolean>;
  configure(c: SelfLockConfig): Promise<void>;
  disable(): Promise<void>;
  markDoneToday(dateKey: string): Promise<void>;
  clearDoneToday(dateKey: string): Promise<void>;
  state(): Promise<SelfLockNativeState>;
  clearAll(): Promise<void>;
  reapply(): Promise<void>;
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
  requestAuthorization: (member: AuthorizationMember = 'individual') =>
    call((m) => m.requestAuthorization(member), 'denied' as AuthorizationResult),
  /** Hands Screen Time permission back to Apple (letting go of a child lock). False when it could not. */
  giveBackAuthorization: () => call((m) => m.giveBackAuthorization(), false),
  pickApps: (copy: PickerCopy) => call((m) => m.pickApps(copy), null as PickedCounts | null),
  pickJariya: (copy: PickerCopy) => call((m) => m.pickJariya(copy), false),
  configure: (c: SelfLockConfig) => call((m) => m.configure(c), undefined),
  disable: () => call((m) => m.disable(), undefined),
  markDoneToday: (dateKey: string) => call((m) => m.markDoneToday(dateKey), undefined),
  /** Takes back a done mark for exactly this day (the server refused the tap that set it). Other days stay. */
  clearDoneToday: (dateKey: string) => call((m) => m.clearDoneToday(dateKey), undefined),
  state: () => call((m) => m.state(), null as SelfLockNativeState | null),
  clearAll: () => call((m) => m.clearAll(), undefined),
  /** Puts the shield and (child mode) the next wake back to match the saved rules, changing nothing. */
  reapply: () => call((m) => m.reapply(), undefined),
};
