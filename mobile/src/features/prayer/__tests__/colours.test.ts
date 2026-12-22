import { palette } from '../../../theme/palettes';
import { clampHsb, contrastRatio, hsbToHex, prayerTileColours, resolvePrayerColours } from '../colours';
import { mergePrayerSettings, type PrayerSettings } from '../settings';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('prayer colours', () => {
  it.each([
    [{ h: 0, s: 1, b: 1 }, '#ff0000'],
    [{ h: 120, s: 1, b: 1 }, '#00ff00'],
    [{ h: 0, s: 0, b: 1 }, '#ffffff'],
    [{ h: 0, s: 0, b: 0 }, '#000000'],
  ])('converts HSB %p to %s', (hsb, expected) => {
    expect(hsbToHex(hsb)).toBe(expected);
  });

  it('clamps hue, saturation, and brightness to their supported ranges', () => {
    expect(clampHsb({ h: 400, s: -0.25, b: 1.5 })).toEqual({ h: 360, s: 0, b: 1 });
  });

  it('calculates WCAG contrast ratio', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBe(21);
  });

  it('uses theme colours when custom colours are null', () => {
    expect(resolvePrayerColours(
      { accent: null, highlight: null, text: null },
      { accent: '#123456', highlight: '#abcdef', text: '#654321' },
    )).toEqual({ accent: '#123456', highlight: '#abcdef', text: '#654321' });
  });
});

describe('prayer colour settings persistence', () => {
  const current = {
    method: 'mwl',
    asrSchool: 'standard',
    cityId: 'london',
    useDeviceLocation: true,
    hijriAdjustment: 0,
    notificationsEnabled: false,
    enabledPrayers: { Fajr: true, Dhuhr: true, Asr: true, Maghrib: true, Isha: true },
    advanceMinutes: 0,
    colours: { accent: null, highlight: null, text: null },
    setMethod: jest.fn(),
    setAsrSchool: jest.fn(),
    setCity: jest.fn(),
    setUseDeviceLocation: jest.fn(),
    setHijriAdjustment: jest.fn(),
    setNotificationsEnabled: jest.fn(),
    setPrayerEnabled: jest.fn(),
    setAdvanceMinutes: jest.fn(),
    setColour: jest.fn(),
    resetColour: jest.fn(),
    resetColours: jest.fn(),
  } as unknown as PrayerSettings;

  it('rejects malformed and out-of-range saved colours while keeping valid slots', () => {
    const merged = mergePrayerSettings({
      colours: {
        accent: { h: 361, s: 1, b: 1 },
        highlight: { h: 210, s: 0.4, b: 0.8 },
        text: { h: 20, s: Number.NaN, b: 0.3 },
      },
    }, current);

    expect(merged.colours).toEqual({
      accent: null,
      highlight: { h: 210, s: 0.4, b: 0.8 },
      text: null,
    });
    expect(mergePrayerSettings({
      colours: { accent: { h: '20', s: 0.5, b: 0.5 } },
    }, current).colours.accent).toBeNull();
  });
});

describe('prayerTileColours', () => {
  const none = { accent: null, highlight: null, text: null };
  for (const family of ['lapis', 'noor', 'nightGold', 'paper'] as const) {
    for (const dark of [false, true]) {
      it(`${family} ${dark ? 'dark' : 'light'}: names and times read at 4.5 on both tiles`, () => {
        const j = palette(family, dark);
        const c = prayerTileColours(none, j);
        expect(contrastRatio(c.name, c.tile)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(c.time, c.tile)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(c.activeName, c.activeTile)).toBeGreaterThanOrEqual(4.5);
        // The Qibla button has no fill now; its words sit on the card, as light as the tiles at most.
        expect(contrastRatio(c.accent, c.tile)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }

  it('Increase Contrast keeps the solid fill, and any picked colour stays readable', () => {
    const high = palette('lapis', false, true);
    expect(prayerTileColours(none, high).activeTile).toBe(high.buttonFill);
    for (const dark of [false, true]) {
      for (const contrastOn of [false, true]) {
        for (let h = 0; h < 360; h += 30) {
          for (const b of [0.1, 0.5, 1]) {
            const c = prayerTileColours({ ...none, highlight: { h, s: 1, b } }, palette('lapis', dark, contrastOn));
            expect(contrastRatio(c.activeTime, c.activeTile)).toBeGreaterThanOrEqual(4.5);
          }
        }
      }
    }
  });
});
