import * as Haptics from 'expo-haptics';
import { haptics } from '../haptics';

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Soft: 'soft', Rigid: 'rigid' },
  NotificationFeedbackType: { Warning: 'warning' },
}));

let clock = 0;

describe('haptics', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    clock += 10_000_000; // fresh epoch per test so throttle state never carries over
    jest.setSystemTime(clock);
    jest.clearAllMocks();
  });
  afterEach(() => jest.useRealTimers());

  const gap = () => jest.advanceTimersByTime(1000);

  it('maps each method to its API once', async () => {
    await haptics.select();
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
    gap();
    await haptics.tick();
    expect(Haptics.impactAsync).toHaveBeenLastCalledWith('light');
    gap();
    await haptics.reveal();
    expect(Haptics.impactAsync).toHaveBeenLastCalledWith('soft');
    gap();
    await haptics.refresh();
    expect(Haptics.impactAsync).toHaveBeenLastCalledWith('rigid');
    gap();
    await haptics.warn();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith('warning');
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(3);
  });

  it('complete fires Medium then Light after 120 ms', async () => {
    gap();
    const done = haptics.complete();
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).toHaveBeenLastCalledWith('medium');
    await jest.advanceTimersByTimeAsync(120);
    await done;
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(2);
    expect(Haptics.impactAsync).toHaveBeenLastCalledWith('light');
  });

  it('drops a tick closer than 120 ms to the previous one', async () => {
    gap();
    await haptics.tick();
    jest.advanceTimersByTime(50);
    await haptics.tick();
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(100);
    await haptics.tick();
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(2);
  });

  it('throttles per kind: tick then select 50 ms apart both fire', async () => {
    gap();
    await haptics.tick();
    jest.advanceTimersByTime(50);
    await haptics.select();
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  });

  it('swallows a rejected haptic call', async () => {
    gap();
    jest.mocked(Haptics.impactAsync).mockRejectedValueOnce(new Error('no engine'));
    await expect(haptics.reveal()).resolves.toBeUndefined();
  });
});
