// Safe wrapper around the Android-only "QuranLock" Expo native module (Task 6).
//
// The native module is resolved lazily with requireOptionalNativeModule, so this
// file is safe to import everywhere: in Expo Go, in jest, on iOS and before the
// Kotlin module exists, every function degrades to a harmless no-op and
// isSupported() is false.
//
// CONTRACT FOR THE KOTLIN MODULE (T6). Register it as Name("QuranLock") and
// implement exactly:
//
//   isSupported(): Boolean                      // Android with the lock service available
//   getPermissions(): { usageAccess: Boolean, overlay: Boolean, notifications: Boolean }
//   openUsageAccessSettings(): Unit
//   openOverlaySettings(): Unit
//   configure(config: NativeLockConfig): Unit   // persist natively, (re)start the guard service
//   clear(): Unit                               // forget config, stop the service
//   unlockUntil(ms: Number): Unit               // local unlock until epoch ms
//   drainTamper(): List<String>                 // TamperType values, returned once then forgotten
//   listLaunchableApps(): List<{ package: String, label: String }>
//
// All times are epoch milliseconds. NativeLockConfig.allowlist holds package
// names only (labels live on the server). unlockedUntilMs is null when no
// override or goal unlock is active.
import { requireOptionalNativeModule } from 'expo-modules-core';

export interface NativeLockConfig {
  enabled: boolean;
  lockFromMs: number;
  lockUntilMs: number;
  unlockedUntilMs: number | null;
  allowlist: string[];
  lastCheckinMs: number;
  failOpenAfterMs: number;
  openAppUri: string;
}

export interface Permissions {
  usageAccess: boolean;
  overlay: boolean;
  notifications: boolean;
}

export type TamperType = 'usage_access_revoked' | 'overlay_revoked' | 'service_stopped';

export interface LaunchableApp {
  package: string;
  label: string;
}

interface QuranLockModule {
  isSupported(): boolean;
  getPermissions(): Permissions | Promise<Permissions>;
  openUsageAccessSettings(): void | Promise<void>;
  openOverlaySettings(): void | Promise<void>;
  configure(config: NativeLockConfig): void | Promise<void>;
  clear(): void | Promise<void>;
  unlockUntil(ms: number): void | Promise<void>;
  drainTamper(): TamperType[] | Promise<TamperType[]>;
  listLaunchableApps(): LaunchableApp[] | Promise<LaunchableApp[]>;
}

const NONE: Permissions = { usageAccess: false, overlay: false, notifications: false };

function mod(): QuranLockModule | null {
  try {
    return requireOptionalNativeModule<QuranLockModule>('QuranLock');
  } catch {
    return null;
  }
}

async function call<T>(fn: (m: QuranLockModule) => T | Promise<T>, fallback: T): Promise<T> {
  const m = mod();
  if (!m) return fallback;
  return await fn(m);
}

export const quranLockNative = {
  isSupported(): boolean {
    try {
      return mod()?.isSupported() === true;
    } catch {
      return false;
    }
  },
  getPermissions: (): Promise<Permissions> => call((m) => m.getPermissions(), NONE),
  openUsageAccessSettings: (): Promise<void> => call((m) => m.openUsageAccessSettings(), undefined),
  openOverlaySettings: (): Promise<void> => call((m) => m.openOverlaySettings(), undefined),
  configure: (config: NativeLockConfig): Promise<void> => call((m) => m.configure(config), undefined),
  clear: (): Promise<void> => call((m) => m.clear(), undefined),
  unlockUntil: (ms: number): Promise<void> => call((m) => m.unlockUntil(ms), undefined),
  drainTamper: (): Promise<TamperType[]> => call((m) => m.drainTamper(), []),
  listLaunchableApps: (): Promise<LaunchableApp[]> => call((m) => m.listLaunchableApps(), []),
};
