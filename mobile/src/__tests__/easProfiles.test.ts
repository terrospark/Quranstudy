import eas from '../../eas.json';

const profiles = eas.build as Record<string, { extends?: string; channel?: string; env?: Record<string, string> }>;
const CHILD = 'EXPO_PUBLIC_QURAN_LOCK_CHILD';

describe('eas.json build profiles', () => {
  it('only the two child-lock profiles switch the child lock on', () => {
    const withFlag = Object.keys(profiles).filter((n) => profiles[n].env?.[CHILD] !== undefined);
    expect(withFlag.sort()).toEqual(['childlock', 'testflight-childlock']);
    for (const n of withFlag) expect(profiles[n].env?.[CHILD]).toBe('1');
  });

  it('only the internal childlock preview profile shows the Device checks screen, never a TestFlight build', () => {
    const withSpike = Object.keys(profiles).filter((n) => profiles[n].env?.EXPO_PUBLIC_QURAN_LOCK_SPIKE !== undefined);
    expect(withSpike).toEqual(['childlock']);
    expect(profiles['testflight-childlock'].env?.EXPO_PUBLIC_QURAN_LOCK_SPIKE).toBeUndefined();
  });

  it('both child-lock profiles also switch Quran Lock on', () => {
    expect(profiles.childlock.env?.EXPO_PUBLIC_QURAN_LOCK).toBe('1');
    expect(profiles['testflight-childlock'].env?.EXPO_PUBLIC_QURAN_LOCK).toBe('1');
  });

  it('extend the right bases and use their own channel', () => {
    expect(profiles.childlock.extends).toBe('preview');
    expect(profiles['testflight-childlock'].extends).toBe('production');
    expect(profiles.childlock.channel).toBe('childlock');
    expect(profiles['testflight-childlock'].channel).toBe('childlock');
  });

  it('leaves production, preview and the Self-lock profiles without the child flag', () => {
    for (const n of ['preview', 'production', 'selflock', 'testflight-selflock']) {
      expect(profiles[n].env?.[CHILD]).toBeUndefined();
    }
  });

  it('store builds drop the developer entries and point to the public web app', () => {
    expect(profiles.production.env).toMatchObject({
      JARIYA_STORE_BUILD: '1',
      EXPO_PUBLIC_WEB_URL: 'https://jariya.alameenfoundation.org',
    });
    for (const n of ['testflight-selflock', 'testflight-childlock', 'android-testers']) {
      expect(profiles[n].extends).toBe('production');
    }
  });

  it('no Android profile switches Quran Lock on', () => {
    expect(profiles.production.env?.EXPO_PUBLIC_QURAN_LOCK).toBeUndefined();
    expect(profiles['android-testers'].env?.EXPO_PUBLIC_QURAN_LOCK).toBeUndefined();
  });

  it('can submit the TestFlight child-lock build', () => {
    expect((eas.submit as Record<string, unknown>)['testflight-childlock']).toBeDefined();
  });
});
