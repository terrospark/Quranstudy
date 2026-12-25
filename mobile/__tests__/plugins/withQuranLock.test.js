/**
 * @jest-environment node
 */
const withQuranLock = require('../../plugins/withQuranLock');
const { applyQuranLockManifest } = withQuranLock;

function baseManifest() {
  return {
    manifest: {
      $: { 'xmlns:android': 'http://schemas.android.com/apk/res/android' },
      'uses-permission': [{ $: { 'android:name': 'android.permission.INTERNET' } }],
      queries: [
        {
          intent: [
            {
              action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
              data: [{ $: { 'android:scheme': 'https' } }],
            },
          ],
        },
      ],
      application: [{ $: { 'android:name': '.MainApplication' }, activity: [] }],
    },
  };
}

async function runPlugin(manifest) {
  const config = withQuranLock({ name: 'Jariya', slug: 'jariya' });
  const mod = config.mods.android.manifest;
  const result = await mod({
    ...config,
    modResults: manifest,
    modRequest: { platform: 'android', modName: 'manifest', projectRoot: '/tmp', introspect: true },
  });
  return result.modResults.manifest;
}

const names = (nodes) => (nodes || []).map((n) => n.$['android:name']);

describe('withQuranLock config plugin', () => {
  const flag = process.env.EXPO_PUBLIC_QURAN_LOCK;
  afterEach(() => {
    if (flag === undefined) delete process.env.EXPO_PUBLIC_QURAN_LOCK;
    else process.env.EXPO_PUBLIC_QURAN_LOCK = flag;
  });

  it('asks for nothing the lock needs when the build has no lock', async () => {
    delete process.env.EXPO_PUBLIC_QURAN_LOCK;
    const base = baseManifest();
    base.manifest['uses-permission'].push({ $: { 'android:name': 'android.permission.SYSTEM_ALERT_WINDOW' } });
    const m = await runPlugin(base);
    const kept = m['uses-permission'].filter((n) => n.$['tools:node'] !== 'remove');
    expect(names(kept)).toEqual(['android.permission.INTERNET']);
    expect(names(m['uses-permission'].filter((n) => n.$['tools:node'] === 'remove'))).toEqual([
      'android.permission.PACKAGE_USAGE_STATS',
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
    ]);
    expect(m.$['xmlns:tools']).toBe('http://schemas.android.com/tools');
    expect(m.application[0].service).toBeUndefined();
    expect(m.application[0].receiver).toBeUndefined();
  });

  it('registers an android manifest mod that applies the transform', async () => {
    process.env.EXPO_PUBLIC_QURAN_LOCK = '1';
    const m = await runPlugin(baseManifest());
    expect(names(m['uses-permission'])).toContain('android.permission.PACKAGE_USAGE_STATS');
    expect(names(m.application[0].service)).toContain('com.jariya.quranlock.LockService');
  });

  it('adds exactly the required permissions and keeps existing ones', () => {
    const m = applyQuranLockManifest(baseManifest()).manifest;
    expect(names(m['uses-permission'])).toEqual([
      'android.permission.INTERNET',
      'android.permission.PACKAGE_USAGE_STATS',
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
      'android.permission.RECEIVE_BOOT_COMPLETED',
    ]);
  });

  it('never adds QUERY_ALL_PACKAGES', () => {
    const m = applyQuranLockManifest(baseManifest()).manifest;
    expect(names(m['uses-permission'])).not.toContain('android.permission.QUERY_ALL_PACKAGES');
    expect(JSON.stringify(m)).not.toContain('QUERY_ALL_PACKAGES');
  });

  it('declares the LockService as a non-exported specialUse foreground service with its subtype property', () => {
    const app = applyQuranLockManifest(baseManifest()).manifest.application[0];
    const service = app.service.find((s) => s.$['android:name'] === 'com.jariya.quranlock.LockService');
    expect(service.$['android:foregroundServiceType']).toBe('specialUse');
    expect(service.$['android:exported']).toBe('false');
    expect(service.property).toEqual([
      {
        $: {
          'android:name': 'android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE',
          'android:value':
            'Parent-enabled reading goal: blocks other apps until the daily Quran goal is done',
        },
      },
    ]);
  });

  it('declares the BootReceiver for BOOT_COMPLETED and MY_PACKAGE_REPLACED', () => {
    const app = applyQuranLockManifest(baseManifest()).manifest.application[0];
    const receiver = app.receiver.find((r) => r.$['android:name'] === 'com.jariya.quranlock.BootReceiver');
    expect(receiver).toBeDefined();
    expect(names(receiver['intent-filter'][0].action)).toEqual([
      'android.intent.action.BOOT_COMPLETED',
      'android.intent.action.MY_PACKAGE_REPLACED',
    ]);
  });

  it('adds the launcher <queries> intent (plus dialer, settings, home) without dropping existing queries', () => {
    const m = applyQuranLockManifest(baseManifest()).manifest;
    const intents = m.queries[0].intent;
    expect(intents[0].action[0].$['android:name']).toBe('android.intent.action.VIEW');
    const launcher = intents.find(
      (i) =>
        i.action[0].$['android:name'] === 'android.intent.action.MAIN' &&
        names(i.category).includes('android.intent.category.LAUNCHER'),
    );
    expect(launcher).toBeDefined();
    const actions = intents.map((i) => i.action[0].$['android:name']);
    expect(actions).toEqual(
      expect.arrayContaining([
        'android.intent.action.DIAL',
        'android.settings.SETTINGS',
        'com.android.phone.EmergencyDialer.DIAL',
      ]),
    );
  });

  it('is idempotent', () => {
    const once = JSON.stringify(applyQuranLockManifest(baseManifest()));
    const twice = JSON.stringify(applyQuranLockManifest(applyQuranLockManifest(baseManifest())));
    expect(twice).toBe(once);
  });

  it('works on a manifest with no permissions, application or queries yet', () => {
    const m = applyQuranLockManifest({ manifest: { $: {} } }).manifest;
    expect(names(m['uses-permission'])).toHaveLength(5);
    expect(m.application[0].service).toHaveLength(1);
    expect(m.queries[0].intent).toHaveLength(5);
  });
});
