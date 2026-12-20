// The background task writes a run time for the Device checks screen only on an iPhone in the child-lock test build.
import { Platform } from 'react-native';

const mockRecord = jest.fn(async () => undefined);
jest.mock('../child/spike', () => ({ recordBackgroundRun: () => mockRecord() }));
jest.mock('../child/bridge', () => ({ childLockLearner: jest.fn(async () => null) }));
jest.mock('../child/syncChild', () => ({ syncChildLock: jest.fn(async () => 'on') }));
jest.mock('../sync', () => ({ lockedLearnerId: jest.fn(async () => null), syncQuranLock: jest.fn() }));
jest.mock('expo-background-task', () => ({
  BackgroundTaskResult: { Success: 1, Failed: 2 },
  registerTaskAsync: jest.fn(),
}));
let handler: () => Promise<unknown>;
jest.mock('expo-task-manager', () => ({
  defineTask: (_name: string, fn: () => Promise<unknown>) => {
    handler = fn;
  },
  isTaskRegisteredAsync: jest.fn(async () => false),
}));
const mockConfig = { quranLockChildEnabled: false, quranLockSpikeEnabled: false };
jest.mock('../../../config', () => ({ config: mockConfig }));

const setOS = (os: string) => Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
const realOS = Platform.OS;
afterAll(() => setOS(realOS));

beforeAll(() => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('../backgroundTask');
});
beforeEach(() => mockRecord.mockClear());

describe('background task run log (Device checks)', () => {
  it('records a run on an iPhone with the child-lock flag on', async () => {
    setOS('ios');
    mockConfig.quranLockChildEnabled = true;
    mockConfig.quranLockSpikeEnabled = true;
    await handler();
    expect(mockRecord).toHaveBeenCalledTimes(1);
  });
  it('records nothing with the child lock on but the spike flag off', async () => {
    setOS('ios');
    mockConfig.quranLockChildEnabled = true;
    mockConfig.quranLockSpikeEnabled = false;
    await handler();
    expect(mockRecord).not.toHaveBeenCalled();
  });
  it('records nothing on an iPhone with the flag off', async () => {
    setOS('ios');
    mockConfig.quranLockChildEnabled = false;
    await handler();
    expect(mockRecord).not.toHaveBeenCalled();
  });
  it('records nothing on Android, even with the flag on', async () => {
    setOS('android');
    mockConfig.quranLockChildEnabled = true;
    mockConfig.quranLockSpikeEnabled = true;
    await handler();
    expect(mockRecord).not.toHaveBeenCalled();
  });
});
