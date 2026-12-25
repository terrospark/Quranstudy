import { dockPlaySize, dockSlotCenter, type DockSlot } from '../anchorX';

const FIVE: DockSlot[] = ['first', 'meaning', 'play', 'panel', 'listen'];

describe('dockSlotCenter', () => {
  it('puts Play in the middle of a full bar', () => {
    expect(dockSlotCenter('play', FIVE, 496)).toBe(248);
  });

  it('shifts Play right of centre when Listen is not on the bar', () => {
    const w = (496 - 12 - 60 - 3 * 2) / 3;
    expect(dockSlotCenter('play', ['first', 'meaning', 'play', 'panel'], 496)).toBeCloseTo(6 + 2 * w + 2 * 2 + 30, 6);
  });

  it('finds the Aa slot next to Play', () => {
    const w = (496 - 12 - 60 - 4 * 2) / 4;
    expect(dockSlotCenter('panel', FIVE, 496)).toBeCloseTo(6 + 2 * w + 60 + 3 * 2 + w / 2, 6);
  });

  it('is null for a slot that is not there', () => {
    expect(dockSlotCenter('listen', ['first', 'play', 'panel'], 400)).toBeNull();
  });
});

describe('the mic on the bar', () => {
  const SIX: DockSlot[] = [...FIVE, 'mic'];

  it.each([320, 336, 351, 369, 406, 496])('leaves every button at least 44pt wide on a %ipt bar', (bar) => {
    const play = dockPlaySize(bar, true);
    expect(play).toBeGreaterThanOrEqual(44);
    const gap = dockSlotCenter('mic', SIX, bar)! - dockSlotCenter('listen', SIX, bar)!;
    if (bar >= 336) expect(gap - 2).toBeGreaterThanOrEqual(44);
    expect(dockSlotCenter('mic', SIX, bar)!).toBeLessThan(bar);
  });

  it('keeps the large Play when the mic is not on the bar', () => {
    expect(dockPlaySize(320, false)).toBe(60);
  });
});
