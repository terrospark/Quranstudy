import * as Location from 'expo-location';
import { Accelerometer, Magnetometer } from 'expo-sensors';
import { Platform } from 'react-native';
import { magneticHeading, type Vector } from './qibla';

/** `trueHeading` is -1 when only magnetic north is known; `accuracy` is null when the phone does not say. */
export type CompassReading = { trueHeading: number; magHeading: number; accuracy: number | null };
export type CompassWatch = { remove: () => void };

const ANDROID_11 = 30;
const INTERVAL_MS = 60;
/** How much of each new reading is taken: the plain sensors are noisy. */
const SMOOTHING = 0.25;

const blend = (prev: Vector | null, next: Vector): Vector =>
  prev === null
    ? next
    : {
        x: prev.x + (next.x - prev.x) * SMOOTHING,
        y: prev.y + (next.y - prev.y) * SMOOTHING,
        z: prev.z + (next.z - prev.z) * SMOOTHING,
      };

/**
 * expo-location's compass first asks for the last GPS position. Android 10 and older refuse that without
 * the exact location permission, which Jariya does not ask for, so there the sensors are read directly.
 */
export async function watchCompass(onReading: (reading: CompassReading) => void): Promise<CompassWatch> {
  if (Platform.OS === 'android' && Number(Platform.Version) < ANDROID_11) return watchSensors(onReading);
  return Location.watchHeadingAsync(onReading);
}

async function watchSensors(onReading: (reading: CompassReading) => void): Promise<CompassWatch> {
  const available = await Promise.all([Magnetometer.isAvailableAsync(), Accelerometer.isAvailableAsync()]);
  if (available.includes(false)) throw new Error('This phone has no compass');
  let gravity: Vector | null = null;
  let field: Vector | null = null;
  Accelerometer.setUpdateInterval(INTERVAL_MS);
  Magnetometer.setUpdateInterval(INTERVAL_MS);
  const subs = [
    Accelerometer.addListener((reading) => {
      gravity = blend(gravity, reading);
    }),
    Magnetometer.addListener((reading) => {
      field = blend(field, reading);
      const heading = gravity === null ? null : magneticHeading(field, gravity);
      if (heading !== null) onReading({ trueHeading: -1, magHeading: heading, accuracy: null });
    }),
  ];
  return { remove: () => subs.forEach((sub) => sub.remove()) };
}
