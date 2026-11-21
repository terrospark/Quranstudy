import appConfig from '../../app.json';
import { MAX_FONT_SCALE } from '../theme/type';
import { fitMushafPageBox, MUSHAF_MEASURE_SIZE } from '../features/reader/mushafLayout';
import { palette } from '../theme/palettes';

describe('Android Compatibility Pass', () => {
  describe('Screen Sizes & Budgets (320 dp & 360 dp)', () => {
    const mockLines = Array.from({ length: 15 }, (_, i) => ({
      key: `line-${i + 1}`,
      widths: [400, 500, 350, 450, 400], // widths at measure size 100
    }));

    it('successfully computes proportional fit for narrow 320 dp Android screens', () => {
      // 320 dp width with 18dp padding on each side -> 284 pt available width
      const availableWidth = 284;
      const fit = fitMushafPageBox({
        lines: mockLines,
        availableWidth,
        availableHeight: 480,
        lineRatio: 1.36,
      });

      expect(fit.fontSize).toBeGreaterThan(0);
      expect(fit.fontSize).toBeLessThanOrEqual(28);
      expect(fit.lines.length).toBe(15);
      // Ensure no line width exceeds availableWidth
      for (const line of fit.lines) {
        expect(line.naturalWidth).toBeLessThanOrEqual(availableWidth);
      }
    });

    it('successfully computes fit for standard 360 dp Android screens', () => {
      // 360 dp width with 18dp padding -> 324 pt available width
      const availableWidth = 324;
      const fit = fitMushafPageBox({
        lines: mockLines,
        availableWidth,
        availableHeight: 560,
        lineRatio: 1.36,
      });

      expect(fit.fontSize).toBeGreaterThan(0);
      expect(fit.lines.length).toBe(15);
      for (const line of fit.lines) {
        expect(line.naturalWidth).toBeLessThanOrEqual(availableWidth);
      }
    });
  });

  describe('Accessibility & Font Scale (2.0)', () => {
    it('sets MAX_FONT_SCALE to 2 for accessible text scaling', () => {
      expect(MAX_FONT_SCALE).toBe(2);
    });
  });

  describe('Android Manifest & Configuration (app.json)', () => {
    it('enables predictive back gestures on Android', () => {
      expect(appConfig.expo.android?.predictiveBackGestureEnabled).toBe(true);
    });

    it('configures Madinah Night adaptive icon and dark splash screen', () => {
      expect(appConfig.expo.android?.adaptiveIcon?.backgroundColor).toBe('#0B1A15');
      const splash = appConfig.expo.plugins?.find(
        (p) => Array.isArray(p) && p[0] === 'expo-splash-screen',
      ) as [string, { backgroundColor: string; dark?: { backgroundColor: string } }] | undefined;

      expect(splash).toBeDefined();
      expect(splash?.[1]?.backgroundColor).toBe('#ECEEEA');
      expect(splash?.[1]?.dark?.backgroundColor).toBe('#0B1A15');
    });

    it('has no location permissions in production configuration', () => {
      const androidPermissions = (appConfig.expo.android as { permissions?: string[] })?.permissions ?? [];
      expect(androidPermissions).not.toContain('ACCESS_FINE_LOCATION');
      expect(androidPermissions).not.toContain('ACCESS_COARSE_LOCATION');
    });
  });

  describe('Theme High Contrast & Low-RAM Safeguards', () => {
    it('provides accessible high contrast themes for outdoor and vision-impaired users', () => {
      const darkHighContrast = palette('madinahNight', true, true);
      expect(darkHighContrast.highContrast).toBe(true);
      expect(darkHighContrast.bg).toBe('#000000');
      expect(darkHighContrast.ink).toBe('#FFFFFF');

      const lightHighContrast = palette('limestone', false, true);
      expect(lightHighContrast.highContrast).toBe(true);
      expect(lightHighContrast.bg).toBe('#FFFFFF');
      expect(lightHighContrast.ink).toBe('#000000');
    });
  });
});
