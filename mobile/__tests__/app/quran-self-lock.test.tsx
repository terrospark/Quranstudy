import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import QuranSelfLock from '../../app/quran-self-lock';
import { useDailyPortion } from '../../src/api/queries';
import { useSelfLock } from '../../src/features/quranLock/self/useSelfLock';
import { isSelfLockAvailable } from '../../src/native/quranSelfLock';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
}));
jest.mock('../../src/api/queries', () => ({ useActiveLearnerId: () => 'L1', useDailyPortion: jest.fn() }));
jest.mock('../../src/native/quranSelfLock', () => ({ isSelfLockAvailable: jest.fn() }));
jest.mock('../../src/features/quranLock/self/useSelfLock', () => ({
  ...jest.requireActual('../../src/features/quranLock/self/useSelfLock'),
  useSelfLock: jest.fn(),
}));
jest.mock('../../src/api/supabase', () => ({}));

const ON = {
  enabled: true,
  startMinutes: 540,
  lockedNow: true,
  doneToday: false,
  unlocksLeft: 3,
  hasJariya: true,
  authorization: 'approved',
  apps: 4,
  categories: 1,
  websites: 0,
};

function lockWith(state: unknown, over: Record<string, unknown> = {}) {
  const lock = {
    state,
    owner: 'L1',
    busy: false,
    refresh: jest.fn(),
    turnOn: jest.fn(async () => 'jariya'),
    chooseJariya: jest.fn(async () => 'done'),
    turnOff: jest.fn(async () => undefined),
    chooseApps: jest.fn(async () => undefined),
    setStart: jest.fn(async () => undefined),
    ...over,
  };
  (useSelfLock as jest.Mock).mockReturnValue(lock);
  return lock;
}

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const renderScreen = () =>
  render(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <QuranSelfLock />
    </SafeAreaProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  (isSelfLockAvailable as jest.Mock).mockReturnValue(true);
  (useDailyPortion as jest.Mock).mockReturnValue({ data: { settings: { amount: 5 } } });
});

describe('Quran Lock on this iPhone', () => {
  it('says so where Screen Time is not available', async () => {
    (isSelfLockAvailable as jest.Mock).mockReturnValue(false);
    lockWith(null);
    await renderScreen();
    expect(screen.queryByLabelText('Lock apps until I read')).toBeNull();
  });

  it('asks for a Daily Portion first, and cannot be switched on without one', async () => {
    (useDailyPortion as jest.Mock).mockReturnValue({ data: { settings: null } });
    lockWith({ ...ON, enabled: false });
    await renderScreen();
    expect(screen.getByLabelText('Lock apps until I read')).toBeDisabled();
    fireEvent.press(screen.getByLabelText('Set Daily Portion'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/family/daily-goal', params: { id: 'L1' } });
  });

  it('turns on in steps: apps, then the Jariya step, then on', async () => {
    const lock = lockWith({ ...ON, enabled: false });
    await renderScreen();
    await act(async () => {
      fireEvent(screen.getByLabelText('Lock apps until I read'), 'valueChange', true);
    });
    expect(lock.turnOn).toHaveBeenCalled();
    expect(screen.getByText('Now choose Jariya')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Next'));
    });
    expect(lock.chooseJariya).toHaveBeenCalled();
    expect(screen.queryByText('Now choose Jariya')).toBeNull();
  });

  it('explains a refused Screen Time permission', async () => {
    lockWith({ ...ON, enabled: false }, { turnOn: jest.fn(async () => 'denied') });
    await renderScreen();
    await act(async () => {
      fireEvent(screen.getByLabelText('Lock apps until I read'), 'valueChange', true);
    });
    expect(screen.getByText(/needs Screen Time permission/)).toBeTruthy();
  });

  it('shows the state, apps, start time and unlocks left when on, and steps the time by 30 minutes', async () => {
    const lock = lockWith(ON);
    await renderScreen();
    expect(screen.getByText(/^Locked now/)).toBeTruthy();
    expect(screen.getByText('4 apps, 1 category')).toBeTruthy();
    expect(screen.getByText('09:00')).toBeTruthy();
    expect(screen.getByText('3 early openings left today')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Lock starts at, Later'));
    });
    expect(lock.setStart).toHaveBeenCalledWith(570);
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Choose apps to block'));
    });
    expect(lock.chooseApps).toHaveBeenCalled();
  });

  it('asks before turning off', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const lock = lockWith(ON);
    await renderScreen();
    fireEvent(screen.getByLabelText('Lock apps until I read'), 'valueChange', false);
    expect(alert).toHaveBeenCalled();
    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    act(() => buttons.find((b) => b.text === 'Turn off')?.onPress?.());
    expect(lock.turnOff).toHaveBeenCalled();
  });

  it('offers to turn on again when Screen Time permission was taken away', async () => {
    lockWith({ ...ON, authorization: 'denied' });
    await renderScreen();
    expect(screen.getByText(/was turned off in iPhone Settings/)).toBeTruthy();
    expect(screen.queryByText('09:00')).toBeNull();
  });

  it('says to choose apps when Done was tapped with none', async () => {
    const lock = lockWith({ ...ON, enabled: false }, { turnOn: jest.fn(async () => 'noApps') });
    await renderScreen();
    await act(async () => {
      fireEvent(screen.getByLabelText('Lock apps until I read'), 'valueChange', true);
    });
    expect(screen.getByText('Choose apps to block')).toBeTruthy();
    expect(screen.queryByText('Now choose Jariya')).toBeNull();
    expect(lock.chooseJariya).not.toHaveBeenCalled();
  });

  it('says to choose apps when the apps are changed to none', async () => {
    lockWith(ON, { chooseApps: jest.fn(async () => 'noApps') });
    await renderScreen();
    expect(screen.getAllByText('Choose apps to block')).toHaveLength(1);
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Choose apps to block'));
    });
    expect(screen.getAllByText('Choose apps to block')).toHaveLength(2);
  });

  it("holds every control still when the lock was turned on by another profile on this phone", async () => {
    lockWith(ON, { owner: 'OTHER' });
    await renderScreen();
    expect(screen.getByText(/Another profile on this phone turned on this lock/)).toBeTruthy();
    expect(screen.getByLabelText('Lock apps until I read')).toBeDisabled();
    expect(screen.getByLabelText('Choose apps to block')).toBeDisabled();
    expect(screen.getByLabelText('Lock starts at, Later')).toBeDisabled();
    expect(screen.getByLabelText('Lock starts at, Earlier')).toBeDisabled();
  });

  it("keeps the owner's own controls working and says nothing about other profiles", async () => {
    lockWith(ON, { owner: 'L1' });
    await renderScreen();
    expect(screen.queryByText(/Another profile/)).toBeNull();
    expect(screen.getByLabelText('Lock apps until I read')).not.toBeDisabled();
    expect(screen.getByLabelText('Choose apps to block')).not.toBeDisabled();
  });

  it("lets another profile turn the lock on when nobody has one switched on", async () => {
    lockWith({ ...ON, enabled: false }, { owner: 'OTHER' });
    await renderScreen();
    expect(screen.queryByText(/Another profile/)).toBeNull();
    expect(screen.getByLabelText('Lock apps until I read')).not.toBeDisabled();
  });

  it("tells the Learner when Apple would not set the daily schedule", async () => {
    lockWith({ ...ON, scheduleError: 'out of range' });
    await renderScreen();
    expect(screen.getByText('Quran Lock could not set its daily schedule. Turn it off and on again.')).toBeTruthy();
  });

  it('says nothing about the schedule when it was set', async () => {
    lockWith({ ...ON, scheduleError: null });
    await renderScreen();
    expect(screen.queryByText(/daily schedule/)).toBeNull();
  });

  it('keeps the schedule line off a lock that is switched off', async () => {
    lockWith({ ...ON, enabled: false, scheduleError: 'out of range' });
    await renderScreen();
    expect(screen.queryByText(/daily schedule/)).toBeNull();
  });
});
