import { contrast } from '../../../theme/contrast';
import { palette } from '../../../theme/palettes';
import { skyPalette } from '../skyPalette';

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
