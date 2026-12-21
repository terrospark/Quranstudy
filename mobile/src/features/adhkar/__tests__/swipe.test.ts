import { EDGE_GUARD, RUBBER, followed, startsInside, swipeDecision } from '../swipe';

const W = 400;

describe('swipeDecision', () => {
  it('turns to the next page on a far swipe to the left, and to the previous on one to the right', () => {
    expect(swipeDecision(-120, 0, W, false)).toBe('next');
    expect(swipeDecision(120, 0, W, false)).toBe('previous');
  });

  it('reads the other way round in a right-to-left language', () => {
    expect(swipeDecision(-120, 0, W, true)).toBe('previous');
    expect(swipeDecision(120, 0, W, true)).toBe('next');
  });

  it('springs back from a short, slow drag, at 25% of the width and below', () => {
    expect(swipeDecision(-99, -100, W, false)).toBeNull();
    expect(swipeDecision(-100, 0, W, false)).toBe('next');
    expect(swipeDecision(30, 200, W, false)).toBeNull();
    expect(swipeDecision(0, 0, W, false)).toBeNull();
  });

  it('turns on a quick flick even when short', () => {
    expect(swipeDecision(-40, -700, W, false)).toBe('next');
    expect(swipeDecision(40, 700, W, false)).toBe('previous');
    expect(swipeDecision(40, 700, W, true)).toBe('next');
    expect(swipeDecision(-40, -600, W, false)).toBeNull(); // exactly 600 is not faster
  });

  it('keeps the page where it is when a long drag is flicked back', () => {
    expect(swipeDecision(-150, 800, W, false)).toBeNull();
  });

  it('does nothing on a screen with no width yet', () => {
    expect(swipeDecision(-500, -900, 0, false)).toBeNull();
  });
});

describe('startsInside', () => {
  it('leaves the 24 points at either edge to the system', () => {
    expect(startsInside(EDGE_GUARD - 1, W)).toBe(false);
    expect(startsInside(EDGE_GUARD, W)).toBe(true);
    expect(startsInside(W - EDGE_GUARD, W)).toBe(true);
    expect(startsInside(W - EDGE_GUARD + 1, W)).toBe(false);
  });
});

describe('followed', () => {
  it('follows the finger fully towards a page that exists, and a fifth as far where none does', () => {
    expect(followed(-80, false, true, false)).toBe(-80);
    expect(followed(80, false, true, false)).toBe(80 * RUBBER);
    expect(followed(80, false, false, true)).toBe(80);
    expect(followed(-80, false, false, true)).toBe(-80 * RUBBER);
  });

  it('swaps the sides in a right-to-left language', () => {
    expect(followed(80, true, true, false)).toBe(80);
    expect(followed(-80, true, true, false)).toBe(-80 * RUBBER);
  });
});
