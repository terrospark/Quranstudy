// On an iPhone the Android sync stays out, and a Child Device's iPhone leaves the Self-lock alone.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Platform } from 'react-native';
import { useDailyPortion } from '../../../api/queries';
import { isSelfLockAvailable } from '../../../native/quranSelfLock';
import { useChildDevice } from '../../../state/childDevice';
import { selfLockOwner } from '../self/bridge';
import { useSelfLockSync } from '../self/useSelfLockSync';
import { syncQuranLock } from '../sync';
import { useQuranLockSync } from '../useQuranLockSync';

jest.mock('../../../config', () => ({ config: { quranLockEnabled: true } }));
jest.mock('../sync', () => ({ syncQuranLock: jest.fn(async () => 'applied') }));
jest.mock('../backgroundTask', () => ({ registerQuranLockTask: jest.fn(async () => undefined) }));
jest.mock('../../../api/queries', () => ({ useDailyPortion: jest.fn() }));
jest.mock('../../../native/quranSelfLock', () => ({ isSelfLockAvailable: jest.fn() }));
jest.mock('../self/bridge', () => ({
  selfLockOwner: jest.fn(),
  setSelfLockOwner: jest.fn(async () => undefined),
  markSelfLockDone: jest.fn(async () => undefined),
  disableSelfLock: jest.fn(async () => undefined),
}));

const settle = () => act(async () => new Promise<void>((r) => setTimeout(r, 10)));
const setOS = (os: string) => Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
const realOS = Platform.OS;
afterAll(() => setOS(realOS));

beforeEach(() => {
  jest.clearAllMocks();
  useChildDevice.setState({ learnerId: 'kid' } as never);
  (isSelfLockAvailable as jest.Mock).mockReturnValue(true);
  (selfLockOwner as jest.Mock).mockResolvedValue('L1');
  (useDailyPortion as jest.Mock).mockReturnValue({ data: undefined });
});

describe('useQuranLockSync', () => {
  it('syncs on an Android child phone', async () => {
    setOS('android');
    await renderHook(() => useQuranLockSync());
    await settle();
    expect(syncQuranLock).toHaveBeenCalledWith('kid');
  });

  it('does nothing on an iPhone', async () => {
    setOS('ios');
    await renderHook(() => useQuranLockSync());
    await settle();
    expect(syncQuranLock).not.toHaveBeenCalled();
  });
});

describe('useSelfLockSync', () => {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
  );

  it('does not follow a Self-lock owner on a Child Device', async () => {
    await renderHook(() => useSelfLockSync(), { wrapper });
    await settle();
    expect(useDailyPortion).toHaveBeenLastCalledWith(null);
  });

  it('still follows the owner on an adult phone', async () => {
    useChildDevice.setState({ learnerId: null } as never);
    await renderHook(() => useSelfLockSync(), { wrapper });
    await settle();
    expect(useDailyPortion).toHaveBeenLastCalledWith('L1');
  });
});
