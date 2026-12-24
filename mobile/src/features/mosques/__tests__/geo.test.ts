import { Platform } from 'react-native';
import { compassPoint, directionsUrl, distanceKm, roughly } from '../geo';
import { distanceText } from '../mosquesText';

const london = { latitude: 51.5074, longitude: -0.1278 };

it('measures a known distance', () => {
  expect(distanceKm(london, { latitude: 48.8566, longitude: 2.3522 })).toBeCloseTo(343.6, 0);
  expect(distanceKm(london, london)).toBe(0);
});

it('names the eight directions, also across the date line', () => {
  const o = { latitude: 0, longitude: 0 };
  const to = (latitude: number, longitude: number) => compassPoint(o, { latitude, longitude });
  expect([to(1, 0), to(1, 1), to(0, 1), to(-1, 1), to(-1, 0), to(-1, -1), to(0, -1), to(1, -1)]).toEqual(['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']);
  expect(compassPoint({ latitude: 0, longitude: 179.9 }, { latitude: 0, longitude: -179.9 })).toBe('e');
});

it('keeps only about 1 km of the place that is sent', () => {
  expect(roughly(51.507412)).toBe(51.51);
  expect(roughly(-0.127812)).toBe(-0.13);
  expect(JSON.stringify(roughly(1.005))).toMatch(/^\d(\.\d{1,2})?$/);
});

it('says distances no finer than they are worth', () => {
  expect([0, 0.34, 0.96, 0.98, 1.44, 9.94, 9.96, 12.4].map(distanceText)).toEqual(['50 m', '350 m', '950 m', '1 km', '1.4 km', '9.9 km', '10 km', '12 km']);
});

it('opens the maps app the phone has', () => {
  const was = Platform.OS;
  Platform.OS = 'ios';
  expect(directionsUrl(london)).toBe('https://maps.apple.com/?daddr=51.5074,-0.1278');
  Platform.OS = 'android';
  expect(directionsUrl(london)).toBe('https://www.google.com/maps/dir/?api=1&destination=51.5074,-0.1278');
  Platform.OS = was;
});
