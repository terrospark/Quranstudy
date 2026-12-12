import { halqa } from '../halqa';

describe('halqa', () => {
  it('sits everyone on the ring, the first at the top, going round', () => {
    const h = halqa([
      { id: 'a', name: 'Baba', done: true },
      { id: 'b', name: 'Aisha', done: false },
      { id: 'c', name: 'Umar', done: true },
      { id: 'd', name: 'Kaka', done: false },
    ]);
    expect(h.beads.map((b) => b.angle)).toEqual([0, 0.25, 0.5, 0.75]);
    expect(h.read).toBe(2);
    expect(h.closed).toBe(false);
    expect(h.waiting).toEqual(['Aisha', 'Kaka']);
  });

  it('closes when everyone has read', () => {
    const h = halqa([
      { id: 'a', name: 'Baba', done: true },
      { id: 'b', name: 'Mama', done: true },
    ]);
    expect(h.closed).toBe(true);
    expect(h.waiting).toEqual([]);
  });

  it('never closes while someone is still unknown', () => {
    const h = halqa([
      { id: 'a', name: 'Baba', done: true },
      { id: 'b', name: 'Mama', done: null },
    ]);
    expect(h.closed).toBe(false);
    expect(h.waiting).toEqual([]);
    expect(h.read).toBe(1);
  });
});
