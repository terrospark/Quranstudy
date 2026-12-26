import * as Location from 'expo-location';
import { Accelerometer, Magnetometer } from 'expo-sensors';
import { Platform } from 'react-native';
import { watchCompass, type CompassReading } from '../compass';
import { magneticHeading, type Vector } from '../qibla';

jest.mock('expo-location', () => ({ watchHeadingAsync: jest.fn() }));
jest.mock('expo-sensors', () => {
  const sensor = () => ({ isAvailableAsync: jest.fn(), setUpdateInterval: jest.fn(), addListener: jest.fn() });
  return { Accelerometer: sensor(), Magnetometer: sensor() };
});

/** What the sensors read with the top of the phone at `heading`, its top edge lifted by `tilt` degrees. */
function sensorsAt(heading: number, tilt = 0): { field: Vector; gravity: Vector } {
  const h = (heading * Math.PI) / 180;
  const t = (tilt * Math.PI) / 180;
  const toPhone = (east: number, north: number, up: number): Vector => {
    const right = east * Math.cos(h) - north * Math.sin(h);
    const ahead = east * Math.sin(h) + north * Math.cos(h);
    return { x: right, y: ahead * Math.cos(t) + up * Math.sin(t), z: -ahead * Math.sin(t) + up * Math.cos(t) };
  };
  return { field: toPhone(0, 25, -35), gravity: toPhone(0, 0, 1) };
}

describe('magneticHeading', () => {
  it.each([0, 45, 90, 180, 270, 350])('reads %i° with the phone flat and tilted', (heading) => {
    for (const tilt of [0, 30, 60]) {
      const { field, gravity } = sensorsAt(heading, tilt);
      const off = Math.abs(magneticHeading(field, gravity)! - heading);
      expect(Math.min(off, 360 - off)).toBeLessThan(0.001);
    }
  });

  it('gives no direction in free fall or in a field that runs straight down', () => {
    expect(magneticHeading({ x: 0, y: 25, z: -35 }, { x: 0, y: 0, z: 0 })).toBeNull();
    expect(magneticHeading({ x: 0, y: 0, z: -35 }, { x: 0, y: 0, z: 1 })).toBeNull();
  });
});

describe('watchCompass', () => {
  const phone = (os: string, version: number | string) => {
    jest.replaceProperty(Platform, 'OS', os as never);
    Object.defineProperty(Platform, 'Version', { configurable: true, get: () => version });
  };
  const original = Object.getOwnPropertyDescriptor(Platform, 'Version')!;
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(Location.watchHeadingAsync).mockResolvedValue({ remove: jest.fn() } as never);
    jest.mocked(Accelerometer.isAvailableAsync).mockResolvedValue(true);
    jest.mocked(Magnetometer.isAvailableAsync).mockResolvedValue(true);
  });
  afterEach(() => {
    jest.restoreAllMocks();
    Object.defineProperty(Platform, 'Version', original);
  });

  it.each([['ios', '26.1'], ['android', 30], ['android', 36]])('keeps the usual compass on %s %s', async (os, version) => {
    phone(os, version);
    await watchCompass(() => {});
    expect(Location.watchHeadingAsync).toHaveBeenCalledTimes(1);
    expect(Magnetometer.addListener).not.toHaveBeenCalled();
  });

  it('reads the sensors on Android 10, and stops both of them', async () => {
    phone('android', 29);
    const removed = [jest.fn(), jest.fn()];
    let onGravity: (v: Vector) => void = () => {};
    let onField: (v: Vector) => void = () => {};
    jest.mocked(Accelerometer.addListener).mockImplementation((cb) => {
      onGravity = cb as never;
      return { remove: removed[0] } as never;
    });
    jest.mocked(Magnetometer.addListener).mockImplementation((cb) => {
      onField = cb as never;
      return { remove: removed[1] } as never;
    });
    const readings: CompassReading[] = [];
    const watch = await watchCompass((reading) => readings.push(reading));
    expect(Location.watchHeadingAsync).not.toHaveBeenCalled();

    const { field, gravity } = sensorsAt(90);
    onField(field);
    expect(readings).toHaveLength(0);
    onGravity(gravity);
    onField(field);
    expect(readings).toHaveLength(1);
    expect(readings[0].magHeading).toBeCloseTo(90);
    expect(readings[0]).toMatchObject({ trueHeading: -1, accuracy: null });

    watch.remove();
    for (const remove of removed) expect(remove).toHaveBeenCalledTimes(1);
  });

  it('fails on an old phone without a magnetic sensor, so the screen can say so', async () => {
    phone('android', 28);
    jest.mocked(Magnetometer.isAvailableAsync).mockResolvedValue(false);
    await expect(watchCompass(() => {})).rejects.toThrow();
    expect(Accelerometer.addListener).not.toHaveBeenCalled();
  });
});
