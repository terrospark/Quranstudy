// Copies the shared Quran Lock Swift files into each Screen Time extension target.
// The originals live in modules/quran-lock/ios/Shared; edit those, then run this.
import { copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const files = ['LockRules.swift', 'LockStore.swift'];
const targets = ['QuranLockMonitor', 'QuranLockShield', 'QuranLockShieldAction'];

for (const target of targets) {
  for (const file of files) {
    copyFileSync(join(root, 'modules/quran-lock/ios/Shared', file), join(root, 'targets', target, file));
  }
}
console.log(`Copied ${files.length} files into ${targets.length} targets.`);
