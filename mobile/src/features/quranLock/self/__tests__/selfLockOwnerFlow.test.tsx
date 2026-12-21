// The screen's hook and the root sync work from the same saved owner: turning the lock on or off
// must be seen by the sync at once, not only after the app restarts.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { localDate } from '../../../../api/dates';
import { useDailyPortion } from '../../../../api/queries';
import { quranSelfLockNative } from '../../../../native/quranSelfLock';
import { localDateKey, selfLockOwner, setSelfLockOwner } from '../bridge';
import { useSelfLock } from '../useSelfLock';
import { useSelfLockSync } from '../useSelfLockSync';

jest.mock('../../../../api/queries', () => ({ useDailyPortion: jest.fn() }));
jest.mock('../../../../native/quranSelfLock', () => ({
  isSelfLockAvailable: jest.fn(() => true),
  quranSelfLockNative: {
    state: jest.fn(async () => null),
    requestAuthorization: jest.fn(async () => 'approved'),
    pickApps: jest.fn(async () => ({ apps: 2, categories: 0, websites: 0 })),
    pickJariya: jest.fn(async () => true),
    configure: jest.fn(async () => undefined),
    disable: jest.fn(async () => undefined),
    markDoneToday: jest.fn(async () => undefined),
  },
}));
jest.mock('../../../../notifications/permission', () => ({ ensureNotificationPermission: jest.fn(async () => true) }));

const native = quranSelfLockNative as unknown as Record<string, jest.Mock>;
const portion = useDailyPortion as jest.Mock;
const settings = { amountType: 'ayat', amount: 5 };
const day = (completed: boolean) => ({
  data: { settings, today: { date: localDate(), amountDone: 0, completed } },
});
const noPortion = { data: { settings: null, today: { date: localDate(), amountDone: 0, completed: false } } };

let qc: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={qc}>{children}</QueryClientProvider>
);
const settle = () => act(async () => new Promise<void>((r) => setTimeout(r, 10)));

beforeEach(async () => {
  jest.clearAllMocks();
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await setSelfLockOwner(null);
  portion.mockImplementation(() => ({ data: undefined }));
});
afterEach(() => qc.clear());

describe('self-lock owner and the root sync', () => {
  it("opens the apps at once when the lock is turned on after today's portion is already read", async () => {
    portion.mockImplementation((id: string | null) => (id === 'L1' ? day(true) : { data: undefined }));
    const { result } = await renderHook(
      () => {
        useSelfLockSync();
        return useSelfLock('L1', true);
      },
      { wrapper },
    );
    await settle();
    expect(native.markDoneToday).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.chooseJariya();
    });
    await settle();
    expect(native.markDoneToday).toHaveBeenCalledWith(localDateKey());
  });

  it("does not open the apps on turn-on while today's portion is still unread", async () => {
    portion.mockImplementation((id: string | null) => (id === 'L1' ? day(false) : { data: undefined }));
    const { result } = await renderHook(
      () => {
        useSelfLockSync();
        return useSelfLock('L1', true);
      },
      { wrapper },
    );
    await act(async () => {
      await result.current.chooseJariya();
    });
    await settle();
    expect(native.markDoneToday).not.toHaveBeenCalled();
  });

  it("one Learner turning off and another turning on: the first one's old answer cannot switch the new lock off", async () => {
    await setSelfLockOwner('A');
    let aGone = false;
    portion.mockImplementation((id: string | null) => {
      if (id === 'A') return aGone ? noPortion : day(false);
      if (id === 'B') return day(false);
      return { data: undefined };
    });
    let learner = 'A';
    const { result, rerender } = await renderHook(
      () => {
        useSelfLockSync();
        return useSelfLock(learner, true);
      },
      { wrapper },
    );
    await settle();

    await act(async () => {
      await result.current.turnOff();
    });
    learner = 'B';
    await rerender({});
    await act(async () => {
      await result.current.chooseJariya();
    });
    await settle();
    expect(await selfLockOwner()).toBe('B');

    // A's portion is removed later; A is no longer the owner, so this must not touch B's lock.
    aGone = true;
    await rerender({});
    await settle();
    expect(native.disable).not.toHaveBeenCalled();
    expect(await selfLockOwner()).toBe('B');
  });
});
