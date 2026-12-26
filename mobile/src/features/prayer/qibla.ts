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

export type Vector = { x: number; y: number; z: number };

/**
 * Degrees clockwise from magnetic north that the top of the phone points to, from the magnetic field and
 * gravity (Android's axes and signs). Works with the phone tilted. Null when the two cannot give a direction:
 * free fall, or a field that runs straight up and down.
 */
export function magneticHeading(field: Vector, gravity: Vector): number | null {
  const g = Math.hypot(gravity.x, gravity.y, gravity.z);
  // East is square to both the field and gravity; north is square to gravity and east.
  const ex = field.y * gravity.z - field.z * gravity.y;
  const ey = field.z * gravity.x - field.x * gravity.z;
  const ez = field.x * gravity.y - field.y * gravity.x;
  const e = Math.hypot(ex, ey, ez);
  if (!(g > 0) || !(e > 0.1)) return null;
  const north = (gravity.z * ex - gravity.x * ez) / (g * e);
  return normalizeHeading((Math.atan2(ey / e, north) * 180) / Math.PI);
}
