import { Platform } from 'react-native';
import { normalizeHeading } from '../prayer/qibla';

export interface Point {
  latitude: number;
  longitude: number;
}

const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** Straight-line distance in kilometres. */
export function distanceKm(from: Point, to: Point): number {
  const dLat = rad(to.latitude - from.latitude);
  const dLon = rad(to.longitude - from.longitude);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(from.latitude)) * Math.cos(rad(to.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}

export const COMPASS_POINTS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'] as const;
export type CompassPoint = (typeof COMPASS_POINTS)[number];

/** Which of the eight compass points `to` lies towards. */
export function compassPoint(from: Point, to: Point): CompassPoint {
  const dLon = rad(to.longitude - from.longitude);
  const y = Math.sin(dLon) * Math.cos(rad(to.latitude));
  const x = Math.cos(rad(from.latitude)) * Math.sin(rad(to.latitude)) - Math.sin(rad(from.latitude)) * Math.cos(rad(to.latitude)) * Math.cos(dLon);
  const bearing = normalizeHeading((Math.atan2(y, x) * 180) / Math.PI);
  return COMPASS_POINTS[Math.round(bearing / 45) % 8];
}

/** The only place that leaves the phone: two decimals, about 1 km. The server refuses anything finer. */
export const roughly = (degrees: number): number => Math.round(degrees * 100) / 100;

/** Opens the phone's maps app on the way to a place. */
export function directionsUrl({ latitude, longitude }: Point): string {
  const place = `${latitude},${longitude}`;
  return Platform.OS === 'ios' ? `https://maps.apple.com/?daddr=${place}` : `https://www.google.com/maps/dir/?api=1&destination=${place}`;
}

export function mapsSearchUrl(words: string): string {
  const q = encodeURIComponent(words);
  return Platform.OS === 'ios' ? `https://maps.apple.com/?q=${q}` : `https://www.google.com/maps/search/?api=1&query=${q}`;
}
