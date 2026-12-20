import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { localDate } from '../../../../api/dates';
import { useDailyPortion } from '../../../../api/queries';
import { isSelfLockAvailable } from '../../../../native/quranSelfLock';
import { disableSelfLock, markSelfLockDone, selfLockOwner, setSelfLockOwner } from '../bridge';
import { useSelfLockSync } from '../useSelfLockSync';

jest.mock('../../../../api/queries', () => ({ useDailyPortion: jest.fn() }));
jest.mock('../../../../native/quranSelfLock', () => ({ isSelfLockAvailable: jest.fn() }));
jest.mock('../bridge', () => ({
  selfLockOwner: jest.fn(),
  setSelfLockOwner: jest.fn(async () => undefined),
  markSelfLockDone: jest.fn(async () => undefined),
  disableSelfLock: jest.fn(async () => undefined),
}));

const portion = useDailyPortion as jest.Mock;
const settings = { amountType: 'ayat', amount: 5 };
const state = (completed: boolean, withSettings = true, date = localDate()) => ({
  data: { settings: withSettings ? settings : null, today: { date, amountDone: 0, completed } },
});

let qc: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={qc}>{children}</QueryClientProvider>
);
const settle = () => act(async () => new Promise<void>((r) => setTimeout(r, 10)));

beforeEach(() => {
  jest.clearAllMocks();
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  (isSelfLockAvailable as jest.Mock).mockReturnValue(true);
  (selfLockOwner as jest.Mock).mockResolvedValue('L1');
  portion.mockReturnValue({ data: undefined });
});
afterEach(() => qc.clear());

describe('useSelfLockSync', () => {
  it("reads the owner's Daily Portion and opens the lock once it is completed (read elsewhere)", async () => {
    portion.mockReturnValue(state(true));
    await renderHook(() => useSelfLockSync(), { wrapper });
    await settle();
    expect(portion).toHaveBeenLastCalledWith('L1');
    expect(markSelfLockDone).toHaveBeenCalledWith('L1');
    expect(disableSelfLock).not.toHaveBeenCalled();
  });

  it("does not open today's lock from a saved answer for an earlier day", async () => {
    portion.mockReturnValue(state(true, true, '2020-01-01'));
    await renderHook(() => useSelfLockSync(), { wrapper });
    await settle();
    expect(markSelfLockDone).not.toHaveBeenCalled();
  });

  it('leaves the lock alone while the portion is still unread', async () => {
    portion.mockReturnValue(state(false));
    await renderHook(() => useSelfLockSync(), { wrapper });
    await settle();
    expect(markSelfLockDone).not.toHaveBeenCalled();
    expect(disableSelfLock).not.toHaveBeenCalled();
  });

  it('turns the lock off and forgets the owner when the Daily Portion is removed', async () => {
    portion.mockReturnValue(state(false, false));
    await renderHook(() => useSelfLockSync(), { wrapper });
    await settle();
    expect(disableSelfLock).toHaveBeenCalledTimes(1);
    expect(setSelfLockOwner).toHaveBeenCalledWith(null);
  });

  it('fetches nothing without a self-lock owner, or where the self-lock is unavailable', async () => {
    (selfLockOwner as jest.Mock).mockResolvedValue(null);
    await renderHook(() => useSelfLockSync(), { wrapper });
    await settle();
    expect(portion).toHaveBeenLastCalledWith(null);

    (isSelfLockAvailable as jest.Mock).mockReturnValue(false);
    (selfLockOwner as jest.Mock).mockResolvedValue('L1');
    qc.clear();
    await renderHook(() => useSelfLockSync(), { wrapper });
    await settle();
    expect(selfLockOwner).toHaveBeenCalledTimes(1);
    expect(markSelfLockDone).not.toHaveBeenCalled();
  });
});
