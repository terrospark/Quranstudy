// Shared settings for the three Quran Lock Screen Time extensions (ADR 0026).
// Each extension compiles LockRules.swift and LockStore.swift through symlinks
// to modules/quran-lock/ios/Shared, the same files the QuranSelfLock module uses.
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
