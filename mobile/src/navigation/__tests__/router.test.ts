import { guardRouter, type Router } from '../router';
import { HOLD_MAX_MS, REPEAT_TAP_MS, setTapGuardForTests, settleHeldTaps } from '../../ui/tapGuard';

const fakeRouter = () =>
  ({
    push: jest.fn(),
    navigate: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    goBack: jest.fn(),
    dismiss: jest.fn(),
    canGoBack: jest.fn(() => true),
    setParams: jest.fn(),
  }) as unknown as Router & Record<string, jest.Mock>;

let now = 0;
beforeEach(() => {
  setTapGuardForTests(true);
  now = 10_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
});
afterEach(() => jest.restoreAllMocks());
afterAll(() => setTapGuardForTests(false));

it('opens a screen once when its button is tapped twice', () => {
  const real = fakeRouter();
  const router = guardRouter(() => real);
  router.push('/reader/1');
  now += 150;
  router.push('/reader/1');
  expect(real.push).toHaveBeenCalledTimes(1);
  settleHeldTaps();
  now += 1000;
  router.push('/reader/1');
  expect(real.push).toHaveBeenCalledTimes(2);
});

it('still opens a different screen straight away', () => {
  const real = fakeRouter();
  const router = guardRouter(() => real);
  router.push('/reader/1');
  router.push('/reader/2');
  router.push({ pathname: '/root/[letters]', params: { letters: 'k t b' } } as never);
  expect(real.push).toHaveBeenCalledTimes(3);
});

it('closes once when Close is tapped twice', () => {
  const real = fakeRouter();
  const router = guardRouter(() => real);
  router.back();
  (router as unknown as { goBack: () => void }).goBack();
  router.dismiss();
  router.dismiss();
  expect(real.back).toHaveBeenCalledTimes(1);
  expect(real.goBack).not.toHaveBeenCalled();
  expect(real.dismiss).toHaveBeenCalledTimes(1);
});

it('keeps dismiss-then-open working, and drops both on a second tap', () => {
  const real = fakeRouter();
  const router = guardRouter(() => real);
  const next = () => {
    router.dismiss();
    router.push('/lesson/2');
  };
  next();
  now += 100;
  next();
  expect(real.dismiss).toHaveBeenCalledTimes(1);
  expect(real.push).toHaveBeenCalledTimes(1);
});

it('passes reads and setParams straight through', () => {
  const real = fakeRouter();
  const router = guardRouter(() => real);
  expect(router.canGoBack()).toBe(true);
  router.setParams({ a: '1' });
  router.setParams({ a: '1' });
  expect(real.setParams).toHaveBeenCalledTimes(2);
});

it('looks the router up on every call, as expo-router fills it in after mounting', () => {
  let real = fakeRouter();
  const router = guardRouter(() => real);
  const before = real;
  real = fakeRouter();
  router.push('/a');
  expect(before.push).not.toHaveBeenCalled();
  expect(real.push).toHaveBeenCalledWith('/a');
});

it('drops taps queued behind a screen that is slow to draw, until it has shown', () => {
  const real = fakeRouter();
  const router = guardRouter(() => real);
  router.push('/offline-mushaf');
  // The sheet takes 1.5 s to draw; the taps made meanwhile arrive after it.
  now += 1500;
  router.push('/offline-mushaf');
  expect(real.push).toHaveBeenCalledTimes(1);
  settleHeldTaps();
  now += 300;
  router.push('/offline-mushaf');
  expect(real.push).toHaveBeenCalledTimes(1);
  now += REPEAT_TAP_MS;
  router.push('/offline-mushaf');
  expect(real.push).toHaveBeenCalledTimes(2);
});

it('lets the same screen open again if the first never showed', () => {
  const real = fakeRouter();
  const router = guardRouter(() => real);
  router.push('/offline-mushaf');
  now += HOLD_MAX_MS;
  router.push('/offline-mushaf');
  expect(real.push).toHaveBeenCalledTimes(2);
});
