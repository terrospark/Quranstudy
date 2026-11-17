import { Coordinates, Qibla } from 'adhan';

export function qiblaBearing(latitude: number, longitude: number): number {
  return (Qibla(new Coordinates(latitude, longitude)) + 360) % 360;
}

export function normalizeHeading(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}
