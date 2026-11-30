// Local Expo module "QuranLock" (Android only). The app talks to it through
// the safe wrapper in src/native/quranLock.ts, which resolves it lazily with
// requireOptionalNativeModule; this entry exists for autolinking and for
// direct, typed access.
import { requireOptionalNativeModule } from 'expo-modules-core';

import type {
  LaunchableApp,
  NativeLockConfig,
  Permissions,
  TamperType,
} from '../../src/native/quranLock';

export interface QuranLockNativeModule {
  isSupported(): boolean;
  getPermissions(): Permissions;
  openUsageAccessSettings(): void;
  openOverlaySettings(): void;
  configure(config: NativeLockConfig): void;
  clear(): void;
  unlockUntil(ms: number): void;
  drainTamper(): TamperType[];
  listLaunchableApps(): Promise<LaunchableApp[]>;
}

export default requireOptionalNativeModule<QuranLockNativeModule>('QuranLock');
