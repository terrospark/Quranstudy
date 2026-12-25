import { fireEvent, render, screen } from '@testing-library/react-native';
import { blend, contrast, withAlpha } from '../../../theme/contrast';
import { palette } from '../../../theme/palettes';
import { VALID_FAMILIES } from '../../../theme/settings';
import { arcPoint, behindWords, dayProgress, inOpenSky, PrayerBackdrop, skyNow, underMarker } from '../PrayerBackdrop';

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: mockFontScale }),
}));
afterEach(() => {
  mockFontScale = 1;
});

const at = (h: number, m = 0) => new Date(2026, 10, 28, h, m);
const times = { Fajr: at(5), Dhuhr: at(12), Asr: at(15), Maghrib: at(18), Isha: at(19) };

it('places the day between Fajr and Isha, and calls the rest night', () => {
  expect(dayProgress(times, at(5))).toBe(0);
  expect(dayProgress(times, at(12))).toBeCloseTo(0.5);
  expect(dayProgress(times, at(19))).toBe(1);
  expect(dayProgress(times, at(4))).toBeNull();
  expect(dayProgress(times, at(22))).toBeNull();
  expect(dayProgress({ Fajr: at(5) }, at(12))).toBeNull();
});

it('runs the arc over the top and keeps both ends above the row of prayers', () => {
  const start = arcPoint(0, 300, 200);
  const top = arcPoint(0.5, 300, 200);
  const end = arcPoint(1, 300, 200);
  expect(start.x).toBeLessThan(60);
  expect(end.x).toBeCloseTo(300 - start.x);
  expect(end.y).toBeCloseTo(start.y);
  // The prayers start a little over a third of the way down; the crescent is 9 points deep.
  expect(start.y + 9).toBeLessThan(200 * 0.36);
  expect(top.x).toBeCloseTo(150);
  expect(top.y).toBeLessThan(start.y);
});

async function laidOut(now: Date) {
  await render(<PrayerBackdrop times={times} now={now} />);
  const layer = screen.getByTestId('prayer-backdrop', { includeHiddenElements: true });
  await fireEvent(layer, 'layout', { nativeEvent: { layout: { width: 320, height: 220 } } });
  return layer;
}

it('shows the sun on the arc by day, and is decoration only', async () => {
  const layer = await laidOut(at(13));
  expect(layer.props.pointerEvents).toBe('none');
  expect(layer.props.importantForAccessibility).toBe('no-hide-descendants');
  expect(screen.getByTestId('prayer-day-arc', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByTestId('prayer-sun', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByTestId('prayer-moon', { includeHiddenElements: true })).toBeNull();
});

it('shows a crescent at night', async () => {
  await laidOut(at(23));
  expect(screen.getByTestId('prayer-moon', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByTestId('prayer-sun', { includeHiddenElements: true })).toBeNull();
});

it('marks the prayers on the arc by day, and only its two ends at night', async () => {
  const ticks = () => screen.getAllByTestId('prayer-tick', { includeHiddenElements: true }).length;
  await laidOut(at(13));
  expect(ticks()).toBe(5);
  await laidOut(at(23));
  expect(ticks()).toBe(2);
});

describe('the moon rides the same arc, from Isha to the next Fajr', () => {
  const moonAt = (now: Date) => {
    const sky = skyNow(times, now);
    expect(sky?.body).toBe('moon');
    return sky!.t;
  };

  it('rises just after Isha, stands at the top halfway, and sets at Fajr', () => {
    expect(moonAt(at(19, 1))).toBeCloseTo(1 / 600);
    expect(moonAt(at(23, 59))).toBeCloseTo(299 / 600);
    expect(moonAt(at(0))).toBeCloseTo(0.5);
    expect(moonAt(at(4, 59))).toBeCloseTo(599 / 600);
  });

  it('never jumps back at midnight, when the times become the new day’s', () => {
    expect(moonAt(at(0, 1))).toBeGreaterThan(moonAt(at(23, 59)));
  });

  it('hands over to the sun at Fajr and back after Isha', () => {
    expect(skyNow(times, at(5))).toEqual({ body: 'sun', t: 0 });
    expect(skyNow(times, at(19))).toEqual({ body: 'sun', t: 1 });
  });

  it('keeps the sun up until an Isha that falls after midnight', () => {
    const late = { Fajr: at(2), Dhuhr: at(13), Asr: at(17), Maghrib: at(22), Isha: new Date(2026, 10, 29, 0, 30) };
    expect(skyNow(late, at(0, 10))?.body).toBe('sun');
    expect(skyNow(late, at(1))?.body).toBe('moon');
    expect(skyNow(late, at(1))!.t).toBeCloseTo(1 / 3);
  });

  it('shows neither when Fajr or Isha is missing', () => {
    expect(skyNow({ Fajr: at(5) }, at(23))).toBeNull();
  });

  it('is drawn on the arc, not at one fixed place', async () => {
    await laidOut(at(21));
    const place = () => (screen.getByTestId('prayer-marker', { includeHiddenElements: true }).props.matrix as number[]).slice(4);
    const p = arcPoint(0.2, 320, 220);
    expect(place()[0]).toBeCloseTo(p.x, 3);
    expect(place()[1]).toBeCloseTo(p.y, 3);
  });
});

it('reads the city’s clock, as the prayer times do: 13:09 in Abuja is past Dhuhr', () => {
  const utc = (h: number, m: number) => new Date(Date.UTC(2026, 11, 25, h, m));
  const abuja = { Fajr: utc(5, 21), Dhuhr: utc(12, 31), Asr: utc(15, 50), Maghrib: utc(18, 23), Isha: utc(19, 32) };
  const noon = skyNow(abuja, utc(12, 9), 'Africa/Lagos');
  expect(noon).toEqual({ body: 'sun', t: dayProgress(abuja, utc(13, 9)) });
  expect(skyNow(abuja, utc(18, 45), 'Africa/Lagos')?.body).toBe('moon');
});

it('behind the title and the Qibla button, and at large text, is a faint fill with an outline', async () => {
  const strength = async (now: Date) => {
    await laidOut(now);
    return screen.getByTestId('prayer-marker-fill', { includeHiddenElements: true }).props.opacity;
  };
  const outline = () => screen.queryByTestId('prayer-marker-outline', { includeHiddenElements: true });
  expect(await strength(at(0))).toBe(1);
  expect(outline()).toBeNull();
  expect(await strength(at(3))).toBeLessThan(1);
  expect(outline()).toBeTruthy();
  mockFontScale = 1.5;
  expect(await strength(at(0))).toBeLessThan(1);
});

it('leaves the words over the sun or moon readable in every theme, on hard picks and with a picked accent', () => {
  for (const family of VALID_FAMILIES) {
    for (const colour of [null, '#FFFF00', '#FFFFFF', '#000000', '#808080', '#FF0000', '#2E7D4F']) {
      for (const dark of [false, true]) {
        const j = palette(family, dark, false, colour);
        for (const accent of [j.accent, '#5B7FFF', '#C62828']) {
          if (contrast(accent, j.card) < 4.5) continue; // the Learner's own pick, unreadable without a moon too
          const opacity = behindWords(j, accent);
          const ground = underMarker(j, opacity);
          const bad = [j.ink, j.muted, accent].filter((ink) => contrast(ink, ground) < 4.5);
          expect({ family, colour, dark, accent, bad, drawn: opacity > 0 }).toEqual({ family, colour, dark, accent, bad: [], drawn: true });
        }
      }
    }
  }
});

it('keeps the grey line readable in the glow of the full-strength moon', () => {
  for (const family of VALID_FAMILIES) {
    for (const dark of [false, true]) {
      const j = palette(family, dark, false, null);
      // The line's letters start 11 points or more under the lowest full-strength moon; the glow is 34 wide.
      const ground = blend(withAlpha(j.gold, 0.28 * (1 - 11 / 34)), j.card);
      expect({ family, dark, ok: contrast(j.muted, ground) >= 4.5 }).toEqual({ family, dark, ok: true });
    }
  }
});

it('shows the full-strength moon only clear of the words, at every width and on the other side in Arabic', () => {
  const y = 27;
  for (const width of [280, 335, 390, 700]) {
    expect(inOpenSky({ x: 130, y }, width, false)).toBe(false); // the end of "Prayer times"
    expect(inOpenSky({ x: 140, y }, width, false)).toBe(true);
    expect(inOpenSky({ x: width - 120, y }, width, false)).toBe(false); // the edge of the Qibla button
    expect(inOpenSky({ x: width - 130, y }, width, false)).toBe(true);
    expect(inOpenSky({ x: 120, y }, width, true)).toBe(false);
    expect(inOpenSky({ x: width - 130, y }, width, true)).toBe(false);
    expect(inOpenSky({ x: width - 140, y }, width, true)).toBe(true);
  }
  expect(inOpenSky({ x: 200, y: 45 }, 700, false)).toBe(false); // on the line under the title
  expect(inOpenSky({ x: 140, y }, 335, false, 1.2)).toBe(false); // larger words reach further
});
