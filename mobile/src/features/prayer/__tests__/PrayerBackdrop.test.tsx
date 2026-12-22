import { fireEvent, render, screen } from '@testing-library/react-native';
import { arcPoint, dayProgress, moonPoint, PrayerBackdrop } from '../PrayerBackdrop';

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

it('runs the arc from the leading edge, over the top, to the trailing edge', () => {
  const start = arcPoint(0, 300, 200);
  const top = arcPoint(0.5, 300, 200);
  const end = arcPoint(1, 300, 200);
  expect(start.x).toBeCloseTo(18);
  expect(end.x).toBeCloseTo(282);
  expect(start.y).toBeCloseTo(120);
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

it('keeps the moon clear of the Qibla button, on whichever side it is', () => {
  // The button: 44 high, up to about 110 wide with its icon and label, 16 in from the card's edge.
  for (const width of [288, 350, 385, 532]) {
    const { x } = moonPoint(width);
    expect(x + 9).toBeLessThan(width - 16 - 110);
    expect(x - 9).toBeGreaterThan(16 + 110);
  }
});

it('leaves the moon out at large text, where the title reaches the middle', async () => {
  mockFontScale = 1.5;
  await laidOut(at(23));
  expect(screen.queryByTestId('prayer-moon', { includeHiddenElements: true })).toBeNull();
});
