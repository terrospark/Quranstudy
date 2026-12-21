import { describe, expect, it } from 'vitest';
import {
  MAX_ALLOWLIST,
  mergeAllowlist,
  normaliseTime,
  overrideBody,
  putBody,
} from '../../src/quranLock/settingsInput.js';

const app = (n: number) => ({ package: `com.example.app${n}`, label: `App ${n}` });

describe('putBody', () => {
  it('accepts a full valid body', () => {
    const r = putBody.safeParse({
      enabled: true,
      lockStartTime: '16:00',
      allowlistAdd: [{ package: 'com.whatsapp', label: 'WhatsApp' }],
      allowlistRemove: ['com.old.app'],
      deviceId: '00000000-0000-4000-8000-000000000001',
      emailAlerts: true,
      requireAdhkar: true,
      acknowledgedPolicy: true,
      parentPin: '123456',
    });
    expect(r.success).toBe(true);
  });

  it('takes requireAdhkar as a boolean only', () => {
    expect(putBody.safeParse({ requireAdhkar: false }).success).toBe(true);
    expect(putBody.safeParse({ requireAdhkar: 'yes' }).success).toBe(false);
  });

  it('accepts an empty body and rejects unknown keys', () => {
    expect(putBody.safeParse({}).success).toBe(true);
    expect(putBody.safeParse({ usage: [] }).success).toBe(false);
  });

  it.each(['24:00', '9:00', '16:60', '1600', '16:00:00', 'ab:cd', ''])(
    'rejects lockStartTime %j',
    (t) => {
      expect(putBody.safeParse({ lockStartTime: t }).success).toBe(false);
    },
  );

  it.each(['00:00', '09:05', '23:00'])('accepts lockStartTime %s', (t) => {
    expect(putBody.safeParse({ lockStartTime: t }).success).toBe(true);
  });

  // Screen Time needs a 15-minute window before midnight, so a later start never engages on iPhone.
  it.each(['23:01', '23:30', '23:44', '23:59'])(
    'rejects lockStartTime %s as too late to lock',
    (t) => {
      expect(putBody.safeParse({ lockStartTime: t }).success).toBe(false);
    },
  );

  it.each(['whatsapp', '1com.app', 'com..app', 'com.app.', 'com.app name', '.com.app', 'com.a-b'])(
    'rejects package %j',
    (p) => {
      expect(putBody.safeParse({ allowlistAdd: [{ package: p, label: 'X' }] }).success).toBe(false);
    },
  );

  it.each(['com.whatsapp', 'com.google.android.apps.maps', 'a.b', 'com.my_app.v2'])(
    'accepts package %s',
    (p) => {
      expect(putBody.safeParse({ allowlistAdd: [{ package: p, label: 'X' }] }).success).toBe(true);
    },
  );

  it('limits labels to 1-40 characters and trims them', () => {
    const add = (label: string) => putBody.safeParse({ allowlistAdd: [{ package: 'a.b', label }] });
    expect(add('').success).toBe(false);
    expect(add('   ').success).toBe(false);
    expect(add('x'.repeat(41)).success).toBe(false);
    expect(add('x'.repeat(40)).success).toBe(true);
    const r = add('  Maps  ');
    expect(r.success && r.data.allowlistAdd?.[0]?.label).toBe('Maps');
  });

  it('requires acknowledgedPolicy to be literally true and the PIN to be 6 digits', () => {
    expect(putBody.safeParse({ acknowledgedPolicy: false }).success).toBe(false);
    expect(putBody.safeParse({ parentPin: '12345' }).success).toBe(false);
    expect(putBody.safeParse({ parentPin: '12345a' }).success).toBe(false);
  });

  it('does not let one request add more than the cap', () => {
    const add = Array.from({ length: MAX_ALLOWLIST + 1 }, (_, i) => app(i));
    expect(putBody.safeParse({ allowlistAdd: add }).success).toBe(false);
  });
});

describe('overrideBody', () => {
  it('accepts 1..240 minutes only', () => {
    expect(overrideBody.safeParse({ minutes: 1 }).success).toBe(true);
    expect(overrideBody.safeParse({ minutes: 240 }).success).toBe(true);
    expect(overrideBody.safeParse({ minutes: 241 }).success).toBe(false);
    expect(overrideBody.safeParse({ minutes: 0 }).success).toBe(false);
    expect(overrideBody.safeParse({ minutes: 1.5 }).success).toBe(false);
    expect(overrideBody.safeParse({ minutes: 10, extra: 1 }).success).toBe(false);
  });
});

describe('mergeAllowlist', () => {
  it('adds entries after the existing ones', () => {
    const r = mergeAllowlist([app(1)], [app(2)], []);
    expect(r).toEqual({ ok: true, list: [app(1), app(2)] });
  });

  it('removes by package id', () => {
    const r = mergeAllowlist([app(1), app(2)], [], [app(1).package]);
    expect(r).toEqual({ ok: true, list: [app(2)] });
  });

  it('replaces the label when a package is added again, without duplicating', () => {
    const r = mergeAllowlist([app(1)], [{ package: app(1).package, label: 'Renamed' }], []);
    expect(r).toEqual({ ok: true, list: [{ package: app(1).package, label: 'Renamed' }] });
  });

  it('applies removals before additions, so a package can be removed and re-added', () => {
    const r = mergeAllowlist(
      [app(1)],
      [{ package: app(1).package, label: 'New' }],
      [app(1).package],
    );
    expect(r).toEqual({ ok: true, list: [{ package: app(1).package, label: 'New' }] });
  });

  it('ignores removing a package that is not there', () => {
    expect(mergeAllowlist([app(1)], [], ['no.such.app'])).toEqual({ ok: true, list: [app(1)] });
  });

  it('allows exactly the cap and refuses one more', () => {
    const full = Array.from({ length: MAX_ALLOWLIST }, (_, i) => app(i));
    expect(mergeAllowlist([], full, [])).toEqual({ ok: true, list: full });
    expect(mergeAllowlist(full, [app(99)], [])).toEqual({ ok: false, error: 'allowlist_full' });
    // freeing a slot in the same request makes room
    expect(mergeAllowlist(full, [app(99)], [app(0).package])).toMatchObject({ ok: true });
  });

  it('does not mutate its inputs', () => {
    const cur = [app(1)];
    mergeAllowlist(cur, [app(2)], [app(1).package]);
    expect(cur).toEqual([app(1)]);
  });
});

describe('normaliseTime', () => {
  it('cuts a Postgres time to HH:MM', () => {
    expect(normaliseTime('16:00:00')).toBe('16:00');
    expect(normaliseTime('09:05:00')).toBe('09:05');
    expect(normaliseTime('16:00')).toBe('16:00');
  });
});
