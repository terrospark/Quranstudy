import { Platform } from 'react-native';
import { hasReciteEngine, prepareRecite } from '../../../native/jariyaRecite';
import { reciteSupport } from '../reciteSupport';

jest.mock('../../../native/jariyaRecite', () => ({ hasReciteEngine: jest.fn(), prepareRecite: jest.fn() }));

const engine = hasReciteEngine as jest.Mock;
const prepare = prepareRecite as jest.Mock;
const os = Platform.OS;

beforeEach(() => {
  jest.clearAllMocks();
  Platform.OS = 'ios';
  engine.mockReturnValue(true);
  prepare.mockResolvedValue(true);
});
afterEach(() => {
  Platform.OS = os;
});

it('is ready on an iPhone whose build has the listener and loads the model', async () => {
  await expect(reciteSupport()).resolves.toBe('ready');
  expect(prepare).toHaveBeenCalledTimes(1);
});

it('is unavailable on Android, without touching the listener', async () => {
  Platform.OS = 'android';
  await expect(reciteSupport()).resolves.toBe('unavailable');
  expect(prepare).not.toHaveBeenCalled();
});

it('is unavailable in a build without the listener', async () => {
  engine.mockReturnValue(false);
  await expect(reciteSupport()).resolves.toBe('unavailable');
  expect(prepare).not.toHaveBeenCalled();
});

it('is unavailable when the model does not load', async () => {
  prepare.mockResolvedValue(false);
  await expect(reciteSupport()).resolves.toBe('unavailable');
});

it('is unavailable rather than failing when the check throws', async () => {
  engine.mockImplementation(() => {
    throw new Error('boom');
  });
  await expect(reciteSupport()).resolves.toBe('unavailable');
  engine.mockReturnValue(true);
  prepare.mockRejectedValue(new Error('boom'));
  await expect(reciteSupport()).resolves.toBe('unavailable');
});
