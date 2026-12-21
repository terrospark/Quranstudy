import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { ensureNotificationPermission } from '../../../../notifications/permission';
import { quranSelfLockNative } from '../../../../native/quranSelfLock';
import { useChildDevice } from '../../../../state/childDevice';
import { selfLockOwner, setSelfLockOwner } from '../bridge';
import { useSelfLock } from '../useSelfLock';

jest.mock('../../../../native/quranSelfLock', () => ({
  isSelfLockAvailable: jest.fn(() => true),
  quranSelfLockNative: {
    state: jest.fn(async () => null),
    requestAuthorization: jest.fn(async () => 'approved'),
    pickApps: jest.fn(async () => ({ apps: 2, categories: 0, websites: 0 })),
    pickJariya: jest.fn(async () => true),
    configure: jest.fn(async () => undefined),
    disable: jest.fn(async () => undefined),
  },
}));
jest.mock('../../../../notifications/permission', () => ({ ensureNotificationPermission: jest.fn(async () => true) }));
jest.mock('../bridge', () => ({
  setSelfLockOwner: jest.fn(async () => undefined),
  selfLockOwner: jest.fn(async () => null),
}));

const native = quranSelfLockNative as unknown as Record<string, jest.Mock>;
const saveOwner = setSelfLockOwner as jest.Mock;
const savedOwner = selfLockOwner as jest.Mock;

const ON_STATE = {
  enabled: true,
  startMinutes: 540,
  lockedNow: true,
  doneToday: false,
  unlocksLeft: 3,
  hasJariya: true,
  authorization: 'approved',
  mode: 'self',
  apps: 2,
  categories: 0,
  websites: 0,
};

let qc: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={qc}>{children}</QueryClientProvider>
);
const render = (learner: string | null = 'L1', portion = true) =>
  renderHook(() => useSelfLock(learner, portion), { wrapper });

beforeEach(() => {
  jest.clearAllMocks();
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  useChildDevice.setState({ learnerId: null } as never);
  native.state.mockResolvedValue(null);
  savedOwner.mockResolvedValue(null);
});
afterEach(() => qc.clear());

describe('useSelfLock turn-on steps', () => {
  it('needs a Daily Portion before asking for anything', async () => {
    const { result } = await render('L1', false);
    let step: string | undefined;
    await act(async () => {
      step = await result.current.turnOn();
    });
    expect(step).toBe('needsPortion');
    expect(native.requestAuthorization).not.toHaveBeenCalled();
  });

  it('stops when Screen Time is refused or the picker is cancelled', async () => {
    const { result } = await render();
    native.requestAuthorization.mockResolvedValueOnce('denied');
    let step: string | undefined;
    await act(async () => {
      step = await result.current.turnOn();
    });
    expect(step).toBe('denied');
    native.pickApps.mockResolvedValueOnce(null);
    await act(async () => {
      step = await result.current.turnOn();
    });
    expect(step).toBe('cancelled');
    expect(native.configure).not.toHaveBeenCalled();
  });

  it('switches on only after Jariya is picked, and records who owns the lock', async () => {
    const { result } = await render();
    let step: string | undefined;
    await act(async () => {
      step = await result.current.turnOn();
    });
    expect(step).toBe('jariya');
    expect(native.configure).not.toHaveBeenCalled();

    native.pickJariya.mockResolvedValueOnce(false);
    await act(async () => {
      step = await result.current.chooseJariya();
    });
    expect(step).toBe('jariyaRetry');
    expect(native.configure).not.toHaveBeenCalled();

    await act(async () => {
      step = await result.current.chooseJariya();
    });
    expect(step).toBe('done');
    expect(ensureNotificationPermission).toHaveBeenCalledWith({ ask: true });
    expect(native.configure).toHaveBeenCalledWith(
      expect.objectContaining({ enabled: true, startMinutes: 540, notificationsAllowed: true }),
    );
    expect(native.configure.mock.calls[0][0].copy.title).toBe('Quran first');
    expect(setSelfLockOwner).toHaveBeenCalledWith('L1');
  });

  it('turning off switches the lock off and forgets the owner', async () => {
    const { result } = await render();
    await act(async () => {
      await result.current.turnOff();
    });
    expect(native.configure).toHaveBeenCalledWith(expect.objectContaining({ enabled: false }));
    expect(setSelfLockOwner).toHaveBeenCalledWith(null);
  });
});

describe('useSelfLock saves the owner before switching on', () => {
  it('saves the owner first, so a failed switch-on never leaves a lock nobody owns', async () => {
    const { result } = await render();
    await act(async () => {
      await result.current.chooseJariya();
    });
    expect(saveOwner.mock.invocationCallOrder[0]).toBeLessThan(native.configure.mock.invocationCallOrder[0]);
  });

  it('puts the earlier owner back when switching on fails', async () => {
    savedOwner.mockResolvedValue('OLD');
    native.configure.mockRejectedValueOnce(new Error('native failed'));
    const { result } = await render();
    await act(async () => {
      await expect(result.current.chooseJariya()).rejects.toThrow('native failed');
    });
    expect(saveOwner).toHaveBeenNthCalledWith(1, 'L1');
    expect(saveOwner).toHaveBeenLastCalledWith('OLD');
  });

  it('forgets the owner again when there was none before and switching on fails', async () => {
    native.configure.mockRejectedValueOnce(new Error('native failed'));
    const { result } = await render();
    await act(async () => {
      await expect(result.current.chooseJariya()).rejects.toThrow('native failed');
    });
    expect(saveOwner).toHaveBeenLastCalledWith(null);
  });
});

describe('useSelfLock with nothing picked', () => {
  const NOTHING = { apps: 0, categories: 0, websites: 0 };

  it('does not move on to the Jariya step when Done is tapped with no apps', async () => {
    native.pickApps.mockResolvedValueOnce(NOTHING);
    const { result } = await render();
    let step: string | undefined;
    await act(async () => {
      step = await result.current.turnOn();
    });
    expect(step).toBe('noApps');
    expect(native.configure).not.toHaveBeenCalled();
  });

  it('does not re-send the lock when apps are changed to none', async () => {
    native.state.mockResolvedValue(ON_STATE);
    native.pickApps.mockResolvedValueOnce(NOTHING);
    const { result } = await render();
    await act(async () => {});
    native.configure.mockClear();
    let step: string | null | undefined;
    await act(async () => {
      step = await result.current.chooseApps();
    });
    expect(step).toBe('noApps');
    expect(native.configure).not.toHaveBeenCalled();
  });

  it('counts websites and categories as chosen', async () => {
    native.pickApps.mockResolvedValueOnce({ apps: 0, categories: 0, websites: 1 });
    const { result } = await render();
    let step: string | undefined;
    await act(async () => {
      step = await result.current.turnOn();
    });
    expect(step).toBe('jariya');
  });
});

describe("useSelfLock leaves a child's lock alone", () => {
  it('does nothing on a Child Device', async () => {
    useChildDevice.setState({ learnerId: 'kid' } as never);
    const { result } = await render();
    let step: string | undefined;
    await act(async () => {
      step = await result.current.turnOn();
    });
    expect(step).toBe('cancelled');
    await act(async () => {
      step = await result.current.chooseJariya();
    });
    expect(step).toBe('cancelled');
    await act(async () => {
      await result.current.turnOff();
      await result.current.chooseApps();
      await result.current.setStart(600);
    });
    expect(native.requestAuthorization).not.toHaveBeenCalled();
    expect(native.pickApps).not.toHaveBeenCalled();
    expect(native.configure).not.toHaveBeenCalled();
    expect(native.disable).not.toHaveBeenCalled();
    expect(saveOwner).not.toHaveBeenCalled();
  });

  it("does nothing when the phone's lock is in child mode", async () => {
    native.state.mockResolvedValue({ ...ON_STATE, mode: 'child' });
    const { result } = await render();
    await act(async () => {});
    let step: string | undefined;
    await act(async () => {
      step = await result.current.turnOn();
    });
    expect(step).toBe('cancelled');
    await act(async () => {
      await result.current.turnOff();
      await result.current.chooseApps();
      await result.current.setStart(600);
    });
    expect(native.configure).not.toHaveBeenCalled();
    expect(native.disable).not.toHaveBeenCalled();
    expect(native.pickApps).not.toHaveBeenCalled();
    expect(saveOwner).not.toHaveBeenCalled();
  });
});

describe("useSelfLock leaves another profile's lock alone", () => {
  it('does not turn off, re-pick or retime a lock that belongs to another Learner', async () => {
    native.state.mockResolvedValue(ON_STATE);
    savedOwner.mockResolvedValue('OWNER');
    const { result } = await render('L1');
    await act(async () => {});
    await act(async () => {
      await result.current.turnOff();
      await result.current.chooseApps();
      await result.current.setStart(600);
    });
    let step: string | undefined;
    await act(async () => {
      step = await result.current.chooseJariya();
    });
    expect(step).toBe('cancelled');
    expect(native.pickApps).not.toHaveBeenCalled();
    expect(saveOwner).not.toHaveBeenCalled();
    expect(native.configure.mock.calls.filter(([c]) => c.enabled === false)).toHaveLength(0);
  });

  it('lets the owner turn off their own lock', async () => {
    native.state.mockResolvedValue(ON_STATE);
    savedOwner.mockResolvedValue('L1');
    const { result } = await render('L1');
    await act(async () => {});
    await act(async () => {
      await result.current.turnOff();
    });
    expect(native.configure).toHaveBeenCalledWith(expect.objectContaining({ enabled: false }));
    expect(saveOwner).toHaveBeenCalledWith(null);
  });

  it('tells the screen who owns the lock', async () => {
    savedOwner.mockResolvedValue('OWNER');
    const { result } = await render('L1');
    await waitFor(() => expect(result.current.owner).toBe('OWNER'));
  });
});
