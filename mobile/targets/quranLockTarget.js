// Shared settings for the three Quran Lock Screen Time extensions (ADR 0026).
// Each extension holds an exact copy of LockRules.swift and LockStore.swift from
// modules/quran-lock/ios/Shared (real files, because Xcode may skip symlinks in a target folder).
// After editing the originals run `npm run sync:quran-lock-swift`; a jest test checks the copies.
const APP_GROUP = 'group.org.alameenfoundation.jariya';

module.exports = function quranLockTarget(type, frameworks) {
  return {
    type,
    deploymentTarget: '16.4',
    frameworks: ['FamilyControls', 'ManagedSettings', 'DeviceActivity', ...frameworks],
    entitlements: {
      'com.apple.developer.family-controls': true,
      'com.apple.security.application-groups': [APP_GROUP],
    },
  };
};
