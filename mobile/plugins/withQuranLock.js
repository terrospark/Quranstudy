// Expo config plugin for the local Quran Lock module (modules/quran-lock).
//
// Adds, in the app manifest only (the module's own manifest is empty):
// - permissions: PACKAGE_USAGE_STATS, SYSTEM_ALERT_WINDOW, FOREGROUND_SERVICE,
//   FOREGROUND_SERVICE_SPECIAL_USE, RECEIVE_BOOT_COMPLETED
//   (never QUERY_ALL_PACKAGES: package visibility comes from <queries>)
// - the LockService with foregroundServiceType="specialUse" and its
//   PROPERTY_SPECIAL_USE_FGS_SUBTYPE explanation
// - the BootReceiver (BOOT_COMPLETED, MY_PACKAGE_REPLACED)
// - <queries> so launcher apps, the dialer, Settings and the home screen are
//   visible on Android 11+
//
// All of it only when the build switches Quran Lock on (EXPO_PUBLIC_QURAN_LOCK=1). Google reviews these permissions
// closely, so a build without the lock must not ask for them; LOCK_ONLY_PERMISSIONS are then removed outright,
// because Expo's own Android template also asks for SYSTEM_ALERT_WINDOW.
const { withAndroidManifest } = require('expo/config-plugins');

const PERMISSIONS = [
  'android.permission.PACKAGE_USAGE_STATS',
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
  'android.permission.RECEIVE_BOOT_COMPLETED',
];

// Not the plain foreground-service permission (recitation in the background uses it) nor boot (reminders use it).
const LOCK_ONLY_PERMISSIONS = [
  'android.permission.PACKAGE_USAGE_STATS',
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
];

const SERVICE_NAME = 'com.jariya.quranlock.LockService';
const RECEIVER_NAME = 'com.jariya.quranlock.BootReceiver';
const FGS_SUBTYPE_PROPERTY = 'android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE';
const FGS_SUBTYPE_VALUE =
  'Parent-enabled reading goal: blocks other apps until the daily Quran goal is done';

function intent(action, categories = []) {
  const entry = { action: [{ $: { 'android:name': action } }] };
  if (categories.length) entry.category = categories.map((c) => ({ $: { 'android:name': c } }));
  return entry;
}

const QUERY_INTENTS = [
  intent('android.intent.action.MAIN', ['android.intent.category.LAUNCHER']),
  intent('android.intent.action.MAIN', ['android.intent.category.HOME']),
  intent('android.intent.action.DIAL'),
  intent('com.android.phone.EmergencyDialer.DIAL'),
  intent('android.settings.SETTINGS'),
];

function byName(name) {
  return (node) => node && node.$ && node.$['android:name'] === name;
}

/** Pure manifest transform (exported for tests). Idempotent. */
function applyQuranLockManifest(androidManifest) {
  const manifest = androidManifest.manifest;

  manifest['uses-permission'] = manifest['uses-permission'] || [];
  for (const name of PERMISSIONS) {
    if (!manifest['uses-permission'].some(byName(name))) {
      manifest['uses-permission'].push({ $: { 'android:name': name } });
    }
  }

  manifest.application = manifest.application || [{ $: { 'android:name': '.MainApplication' } }];
  const app = manifest.application[0];

  app.service = (app.service || []).filter((s) => !byName(SERVICE_NAME)(s));
  app.service.push({
    $: {
      'android:name': SERVICE_NAME,
      'android:exported': 'false',
      'android:foregroundServiceType': 'specialUse',
    },
    property: [{ $: { 'android:name': FGS_SUBTYPE_PROPERTY, 'android:value': FGS_SUBTYPE_VALUE } }],
  });

  app.receiver = (app.receiver || []).filter((r) => !byName(RECEIVER_NAME)(r));
  app.receiver.push({
    // Exported so the system delivers BOOT_COMPLETED; both actions are
    // protected broadcasts that other apps cannot send.
    $: { 'android:name': RECEIVER_NAME, 'android:exported': 'true' },
    'intent-filter': [
      {
        action: [
          { $: { 'android:name': 'android.intent.action.BOOT_COMPLETED' } },
          { $: { 'android:name': 'android.intent.action.MY_PACKAGE_REPLACED' } },
        ],
      },
    ],
  });

  manifest.queries = manifest.queries || [];
  if (!manifest.queries.length) manifest.queries.push({});
  const queries = manifest.queries[0];
  queries.intent = queries.intent || [];
  const present = new Set(queries.intent.map((i) => JSON.stringify(i)));
  for (const i of QUERY_INTENTS) {
    if (!present.has(JSON.stringify(i))) queries.intent.push(i);
  }

  return androidManifest;
}

/** Pure manifest transform for a build without the lock (exported for tests). Idempotent. */
function removeQuranLockPermissions(androidManifest) {
  const manifest = androidManifest.manifest;
  manifest.$ = { ...manifest.$, 'xmlns:tools': 'http://schemas.android.com/tools' };
  manifest['uses-permission'] = (manifest['uses-permission'] || []).filter(
    (node) => !LOCK_ONLY_PERMISSIONS.some((name) => byName(name)(node)),
  );
  for (const name of LOCK_ONLY_PERMISSIONS) {
    manifest['uses-permission'].push({ $: { 'android:name': name, 'tools:node': 'remove' } });
  }
  return androidManifest;
}

const withQuranLock = (config) =>
  withAndroidManifest(config, (cfg) => {
    cfg.modResults =
      process.env.EXPO_PUBLIC_QURAN_LOCK === '1'
        ? applyQuranLockManifest(cfg.modResults)
        : removeQuranLockPermissions(cfg.modResults);
    return cfg;
  });

module.exports = withQuranLock;
module.exports.applyQuranLockManifest = applyQuranLockManifest;
module.exports.removeQuranLockPermissions = removeQuranLockPermissions;
module.exports.PERMISSIONS = PERMISSIONS;
