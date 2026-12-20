import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { isChildLockAvailable } from '../../../../native/childLock';
import { registerQuranLockTask } from '../../backgroundTask';
import { childLockLearner } from '../bridge';
import { adoptChildLock, syncChildLock } from '../syncChild';
import { useChildDevice } from '../../../../state/childDevice';
import { useChildLockSync } from '../useChildLockSync';

jest.mock('../../../../native/childLock', () => ({ isChildLockAvailable: jest.fn() }));
jest.mock('../../backgroundTask', () => ({ registerQuranLockTask: jest.fn(async () => undefined) }));
jest.mock('../bridge', () => ({ childLockLearner: jest.fn() }));
jest.mock('../syncChild', () => ({
  syncChildLock: jest.fn(async () => 'on'),
  adoptChildLock: jest.fn(async () => 'none'),
}));
jest.mock('../appearance', () => ({
  useChildAppearance: () => async () => ({ copy: { title: 'T' }, colors: {}, notificationsAllowed: false }),
}));

const settle = () => act(async () => new Promise<void>((r) => setTimeout(r, 10)));
let appStateHandler: ((s: string) => void) | null = null;
const remove = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  appStateHandler = null;
  (isChildLockAvailable as jest.Mock).mockReturnValue(true);
  (childLockLearner as jest.Mock).mockResolvedValue('kid');
  useChildDevice.setState({ learnerId: null });
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, h: (s: string) => void) => {
    appStateHandler = h;
    return { remove };
  }) as never);
});

describe('useChildLockSync', () => {
  it('does nothing where the child lock is not available (Android, flag off)', async () => {
    (isChildLockAvailable as jest.Mock).mockReturnValue(false);
    await renderHook(() => useChildLockSync());
    await settle();
    expect(childLockLearner).not.toHaveBeenCalled();
    expect(syncChildLock).not.toHaveBeenCalled();
  });

  it('does nothing without a stored learner and no Child Device learner', async () => {
    (childLockLearner as jest.Mock).mockResolvedValue(null);
    await renderHook(() => useChildLockSync());
    await settle();
    expect(syncChildLock).not.toHaveBeenCalled();
    expect(adoptChildLock).not.toHaveBeenCalled();
    expect(registerQuranLockTask).not.toHaveBeenCalled();
  });

  it('on a Child Device with no lock set up yet, introduces the phone (platform) at launch and each foreground', async () => {
    (childLockLearner as jest.Mock).mockResolvedValue(null);
    useChildDevice.setState({ learnerId: 'kid' });
    await renderHook(() => useChildLockSync());
    await settle();
    expect(adoptChildLock).toHaveBeenCalledWith('kid', { appearance: { copy: { title: 'T' }, colors: {}, notificationsAllowed: false } });
    expect(syncChildLock).not.toHaveBeenCalled();
    (adoptChildLock as jest.Mock).mockClear();
    appStateHandler?.('active');
    await settle();
    expect(adoptChildLock).toHaveBeenCalledTimes(1);
  });

  it('registers the background task once a lock was adopted', async () => {
    (childLockLearner as jest.Mock).mockResolvedValue(null);
    (adoptChildLock as jest.Mock).mockResolvedValueOnce('adopted');
    useChildDevice.setState({ learnerId: 'kid' });
    await renderHook(() => useChildLockSync());
    await settle();
    expect(registerQuranLockTask).toHaveBeenCalled();
  });

  it('registers the background task and syncs at mount, with the appearance', async () => {
    await renderHook(() => useChildLockSync());
    await settle();
    expect(registerQuranLockTask).toHaveBeenCalled();
    expect(syncChildLock).toHaveBeenCalledWith('kid', { appearance: { copy: { title: 'T' }, colors: {}, notificationsAllowed: false } });
  });

  it('syncs again every time the app becomes active, not on other changes', async () => {
    const { unmount } = await renderHook(() => useChildLockSync());
    await settle();
    (syncChildLock as jest.Mock).mockClear();
    appStateHandler?.('background');
    await settle();
    expect(syncChildLock).not.toHaveBeenCalled();
    appStateHandler?.('active');
    await settle();
    expect(syncChildLock).toHaveBeenCalledTimes(1);
    await act(async () => unmount());
    expect(remove).toHaveBeenCalled();
  });
});
