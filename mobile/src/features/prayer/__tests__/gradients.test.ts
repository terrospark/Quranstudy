import { PRAYER_GRADIENTS, prayerGradient } from '../gradients';
import type { PrayerName } from '../times';

function luminance(hex: string): number {
  const channels = hex
    .slice(1)
    .match(/.{2}/g)!
    .map((channel) => parseInt(channel, 16) / 255)
    .map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrast(foreground: string, background: string): number {
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

describe('prayer gradients', () => {
  it('keeps all readable text colours at WCAG AA contrast against every stop', () => {
    const gradients = [
      ...PRAYER_GRADIENTS,
      ...(['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as PrayerName[]).map((prayer) =>
        prayerGradient('byPrayer', prayer)!,
      ),
    ];

    for (const gradient of gradients) {
      for (const foreground of [gradient.ink, gradient.muted, gradient.soft]) {
        for (const stop of gradient.colors) {
          expect(contrast(foreground, stop)).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it('follows the current prayer and leaves the default surface unchanged', () => {
    expect(prayerGradient('default')).toBeNull();
    expect(prayerGradient('byPrayer', 'Fajr')?.colors).toEqual(prayerGradient('dawn')?.colors);
    expect(prayerGradient('byPrayer', 'Dhuhr')?.colors).toEqual(['#DDF4FF', '#B7E4F5', '#8BC9E9']);
    expect(prayerGradient('byPrayer', 'Asr')?.name).toBe('Golden hour');
    expect(prayerGradient('byPrayer', 'Maghrib')?.name).toBe('Sunset');
    expect(prayerGradient('byPrayer', 'Isha')?.name).toBe('Night');
  });
});
