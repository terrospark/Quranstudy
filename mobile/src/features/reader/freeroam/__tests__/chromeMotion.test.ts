import { CHROME, initialChrome, stepChrome, type ChromeScroll } from '../chromeMotion';

const scrollTo = (state: ChromeScroll, ...offsets: number[]) => offsets.reduce(stepChrome, state);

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
