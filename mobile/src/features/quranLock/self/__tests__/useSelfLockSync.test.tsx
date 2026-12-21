import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { localDate } from '../../../../api/dates';
import { useDailyPortion } from '../../../../api/queries';
import { isSelfLockAvailable, quranSelfLockNative } from '../../../../native/quranSelfLock';
import { useInterfaceLanguage } from '../../../../i18n/store';
import { useChildDevice } from '../../../../state/childDevice';
import { disableSelfLock, markSelfLockDone, selfLockOwner, setSelfLockOwner } from '../bridge';
import { useSelfLockSync } from '../useSelfLockSync';

jest.mock('../../../../api/queries', () => ({ useDailyPortion: jest.fn() }));
jest.mock('../../../../native/quranSelfLock', () => ({
  isSelfLockAvailable: jest.fn(),
  quranSelfLockNative: { state: jest.fn(async () => null), configure: jest.fn(async () => undefined) },
}));
jest.mock('../../../../notifications/permission', () => ({ ensureNotificationPermission: jest.fn(async () => true) }));
jest.mock('../bridge', () => ({
  selfLockOwner: jest.fn(),
  setSelfLockOwner: jest.fn(async () => undefined),
  markSelfLockDone: jest.fn(async () => undefined),
  disableSelfLock: jest.fn(async () => undefined),
}));

const portion = useDailyPortion as jest.Mock;
const native = quranSelfLockNative as unknown as Record<string, jest.Mock>;
const ON = { enabled: true, startMinutes: 600, mode: 'self' };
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
  native.state.mockResolvedValue(null);
  useChildDevice.setState({ learnerId: null } as never);
  useInterfaceLanguage.setState({ account: 'en', byLearner: {} } as never);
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

  it("does not switch off a new owner's lock because the old owner's Daily Portion went away", async () => {
    (selfLockOwner as jest.Mock).mockResolvedValueOnce('L1').mockResolvedValue('L2');
    portion.mockReturnValue(state(false, false));
    await renderHook(() => useSelfLockSync(), { wrapper });
    await settle();
    expect(disableSelfLock).not.toHaveBeenCalled();
    expect(setSelfLockOwner).not.toHaveBeenCalled();
  });
});

describe('useSelfLockSync shield wording', () => {
  it('puts the current words and colours on a lock that is on, keeping its start time', async () => {
    native.state.mockResolvedValue(ON);
    await renderHook(() => useSelfLockSync(), { wrapper });
    await settle();
    expect(native.configure).toHaveBeenCalledTimes(1);
    const sent = native.configure.mock.calls[0][0];
    expect(sent).toMatchObject({ enabled: true, startMinutes: 600, notificationsAllowed: true });
    expect(sent.copy.title).toBe('Quran first');
    expect(sent.colors.background).toMatch(/^#[0-9a-fA-F]{6}$/);
  });

  it('sends the new words when the Interface Language changes, without the self-lock screen open', async () => {
    native.state.mockResolvedValue(ON);
    await renderHook(() => useSelfLockSync(), { wrapper });
    await settle();
    const before = native.configure.mock.calls.length;
    await act(async () => {
      useInterfaceLanguage.getState().setLanguage('ha', null);
    });
    await settle();
    expect(native.configure.mock.calls.length).toBeGreaterThan(before);
    expect(native.configure.mock.calls.at(-1)[0].copy.title).not.toBe('Quran first');
  });

  it('leaves a lock that is off, and a child-mode lock, alone', async () => {
    native.state.mockResolvedValue({ ...ON, enabled: false });
    await renderHook(() => useSelfLockSync(), { wrapper });
    await settle();
    native.state.mockResolvedValue({ ...ON, mode: 'child' });
    await renderHook(() => useSelfLockSync(), { wrapper });
    await settle();
    expect(native.configure).not.toHaveBeenCalled();
  });

  it("does not touch the lock on a child's phone, or where the self-lock is unavailable", async () => {
    native.state.mockResolvedValue(ON);
    useChildDevice.setState({ learnerId: 'kid' } as never);
    await renderHook(() => useSelfLockSync(), { wrapper });
    await settle();
    useChildDevice.setState({ learnerId: null } as never);
    (isSelfLockAvailable as jest.Mock).mockReturnValue(false);
    await renderHook(() => useSelfLockSync(), { wrapper });
    await settle();
    expect(native.configure).not.toHaveBeenCalled();
  });
});
