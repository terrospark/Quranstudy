import { blend, contrast, withAlpha } from '../../../theme/contrast';
import { palette } from '../../../theme/palettes';
import { duskDome, nightSky, skyPalette } from '../skyPalette';

it('takes the button colour from the theme, so a chosen accent reaches Begin and Choose a plan', () => {
  const plain = palette('lapis', false);
  const garnet = palette('lapis', false, false, '#A23B52');
  expect(skyPalette(plain).button).toBe(plain.buttonFill);
  expect(skyPalette(garnet).button).toBe(garnet.buttonFill);
  expect(skyPalette(garnet).button).not.toBe(skyPalette(plain).button);
});

it('is light in a light theme and dark in a dark one', () => {
  expect(skyPalette(palette('lapis', false)).base).toBe(palette('lapis', false).bg);
  expect(skyPalette(palette('lapis', true)).dark).toBe(true);
});

const families = ['lapis', 'pearl', 'aurora', 'solarEclipse', 'noor', 'nightGold', 'paper'] as const;
const cases = families.flatMap((f) => [
  [f, false],
  [f, true],
]) as [(typeof families)[number], boolean][];

it.each(cases)('keeps the text readable on the page (%s, dark=%s)', (family, dark) => {
  const sky = skyPalette(palette(family, dark));
  expect(contrast(sky.ink, sky.base)).toBeGreaterThanOrEqual(7);
  expect(contrast(sky.buttonInk, sky.button)).toBeGreaterThanOrEqual(4.5);
  for (const glow of Object.values(sky.glow)) expect(contrast(sky.ink, glow)).toBeGreaterThanOrEqual(4.5);
});

const lightFamilies = families.map((f) => [f] as const);

it.each(lightFamilies)('draws rings, stars and lights you can see on a light page (%s)', (family) => {
  const sky = skyPalette(palette(family, false));
  expect(contrast(sky.ring, sky.base)).toBeGreaterThanOrEqual(2);
  // The faintest ring (outermost, dashed) must still show.
  expect(contrast(blend(withAlpha(sky.ring, sky.ringFloor), sky.base), sky.base)).toBeGreaterThanOrEqual(1.5);
  expect(sky.lightFloor).toBeGreaterThanOrEqual(0.6);
  expect(sky.starOpacity).toBeGreaterThanOrEqual(1.2);
});

it.each(lightFamilies)('gives a light theme a night sky to draw the orbits on (%s)', (family) => {
  const light = palette(family, false);
  const night = nightSky(light, null);
  expect(night.dark).toBe(true);
  expect(contrast(night.ink, night.base)).toBeGreaterThanOrEqual(7);
  expect(nightSky(palette(family, true), null)).toEqual(skyPalette(palette(family, true)));
});

it('keeps the chosen accent in the night sky', () => {
  const garnet = nightSky(palette('lapis', false, false, '#A23B52'), '#A23B52');
  expect(garnet.button).toBe(palette('lapis', true, false, '#A23B52').buttonFill);
});

it('fades the dusk dome from night at its heart to nothing at its rim', () => {
  const night = nightSky(palette('lapis', false), null);
  const stops = duskDome(night, 'Isha');
  expect(stops[0]).toMatchObject({ offset: 0, color: night.glow.Isha });
  expect(stops[0].opacity).toBeGreaterThanOrEqual(0.9);
  expect(stops.at(-1)).toMatchObject({ offset: 1, opacity: 0 });
  // Dark enough under the inner rings that the night's own ink reads there.
  expect(contrast(night.ink, night.glow.Isha)).toBeGreaterThanOrEqual(4.5);
});
