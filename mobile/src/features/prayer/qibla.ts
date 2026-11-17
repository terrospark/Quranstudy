import { Coordinates, Qibla } from 'adhan';

const KAABA = { latitude: 21.4225, longitude: 39.8262 };

export function qiblaBearing(latitude: number, longitude: number): number {
  return (Qibla(new Coordinates(latitude, longitude)) + 360) % 360;
}

export function normalizeHeading(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

/** Signed shortest turn from `from` to `to` in degrees: positive is clockwise (right), range (-180, 180]. */
export function signedTurn(from: number, to: number): number {
  const d = normalizeHeading(to - from);
  return d > 180 ? d - 360 : d;
}

/** Great-circle distance to the Kaaba, in kilometres. */
export function distanceToKaabaKm(latitude: number, longitude: number): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(KAABA.latitude - latitude);
  const dLon = rad(KAABA.longitude - longitude);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(latitude)) * Math.cos(rad(KAABA.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
