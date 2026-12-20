import { lstatSync, readFileSync } from 'fs';
import { join } from 'path';

// The Screen Time extensions each compile their own copy of the shared Swift files. A copy that
// drifts would make the block screen and the app disagree about when the lock is up.
const root = join(__dirname, '../../../../..');
const files = ['LockRules.swift', 'LockStore.swift'];
const targets = ['QuranLockMonitor', 'QuranLockShield', 'QuranLockShieldAction'];

describe('Quran Lock shared Swift files', () => {
  for (const target of targets) {
    for (const file of files) {
      it(`${target}/${file} is an exact copy of the original (npm run sync:quran-lock-swift)`, () => {
        const copy = join(root, 'targets', target, file);
        expect(lstatSync(copy).isSymbolicLink()).toBe(false);
        expect(readFileSync(copy, 'utf8')).toBe(readFileSync(join(root, 'modules/quran-lock/ios/Shared', file), 'utf8'));
      });
    }
  }
});
