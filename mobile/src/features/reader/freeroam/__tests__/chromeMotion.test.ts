import { act, renderHook } from '@testing-library/react-native';

import { CHROME, initialChrome, stepChrome, useAdaptiveChrome, type ChromeScroll } from '../chromeMotion';

const scrollTo = (state: ChromeScroll, ...offsets: number[]) => offsets.reduce((at, offset) => stepChrome(at, offset), state);

describe('stepChrome', () => {
  it('starts open and takes the first event as a baseline', () => {
    const state = stepChrome(initialChrome, 9000);
    expect(state.compact).toBe(false);
    expect(state.ready).toBe(true);
  });

  it('tucks after reading down past the threshold, not before', () => {
    const base = scrollTo(initialChrome, 500);
    expect(scrollTo(base, 520, 540).compact).toBe(false);
    expect(scrollTo(base, 520, 540, 500 + CHROME.hideAfter).compact).toBe(true);
  });

  it('opens again on a short pull back up', () => {
    const tucked = scrollTo(initialChrome, 500, 540, 600, 700);
    expect(tucked.compact).toBe(true);
    expect(scrollTo(tucked, 690).compact).toBe(true);
    expect(scrollTo(tucked, 690, 700 - CHROME.showAfter).compact).toBe(false);
  });

  it('stays open near the top, even moving down', () => {
    expect(scrollTo(initialChrome, 0, 20, CHROME.topZone).compact).toBe(false);
  });

  it('opens at the top after being tucked', () => {
    const tucked = scrollTo(initialChrome, 500, 600, 700);
    expect(scrollTo(tucked, 400, 200, 10).compact).toBe(false);
  });

  it('adds up tiny moves, as the slow Auto Scroll makes', () => {
    let state = scrollTo(initialChrome, 800);
    for (let i = 1; i <= 200; i += 1) state = stepChrome(state, 800 + i * 0.4);
    expect(state.compact).toBe(true);
  });

  it('treats a huge jump as a jump, not a drag', () => {
    const state = scrollTo(initialChrome, 0, 20000);
    expect(state.compact).toBe(false);
    expect(scrollTo(state, 20010).compact).toBe(false);
  });

  it('ignores the bounce above the top', () => {
    expect(scrollTo(initialChrome, 300, 200, 0, -40).compact).toBe(false);
  });
});

describe('the list correcting its own place', () => {
  it('neither tucks nor opens the bar when pages above are measured taller or shorter', () => {
    const open = scrollTo(initialChrome, 5000, 5020);
    expect(stepChrome(open, 5320, true).compact).toBe(false);
    const tucked = scrollTo(initialChrome, 5000, 5060, 5100);
    expect(tucked.compact).toBe(true);
    expect(stepChrome(tucked, 4800, true).compact).toBe(true);
  });

  it('still opens the bar when a correction lands at the very top', () => {
    const tucked = scrollTo(initialChrome, 5000, 5060, 5100);
    expect(stepChrome(tucked, 10, true).compact).toBe(false);
  });

  it('keeps counting the Learner\'s own scroll across a correction', () => {
    const base = scrollTo(initialChrome, 5000, 5040);
    const corrected = stepChrome(base, 5240, true);
    expect(scrollTo(corrected, 5240 + CHROME.hideAfter - 40).compact).toBe(true);
  });
});

describe('useAdaptiveChrome', () => {
  it('tucks without a scroll, and a pull back up from there opens it again', async () => {
    const { result } = await renderHook(() => useAdaptiveChrome());
    await act(async () => result.current.onOffset(5000));
    expect(result.current.compact).toBe(false);
    await act(async () => result.current.tuck());
    expect(result.current.compact).toBe(true);
    await act(async () => result.current.onOffset(5000 - CHROME.showAfter));
    expect(result.current.compact).toBe(false);
  });

  it('opens again on reveal after a tuck', async () => {
    const { result } = await renderHook(() => useAdaptiveChrome());
    await act(async () => result.current.tuck());
    await act(async () => result.current.reveal());
    expect(result.current.compact).toBe(false);
  });
});
