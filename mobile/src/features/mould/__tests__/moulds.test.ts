import { MOULDS, ROOTS, pour } from '../moulds';

const root = (en: string) => ROOTS.find((r) => r.en === en)!;
const mould = (id: string) => MOULDS.find((m) => m.id === id)!;

describe('pour', () => {
  it.each([
    ['writing', 'doer', 'كَاتِب'],
    ['writing', 'doneTo', 'مَكْتُوب'],
    ['writing', 'place', 'مَكْتَب'],
    ['knowing', 'doer', 'عَالِم'],
    ['knowing', 'doneTo', 'مَعْلُوم'],
    ['worship', 'doer', 'عَابِد'],
    ['worship', 'doneTo', 'مَعْبُود'],
    ['worship', 'place', 'مَعْبَد'],
    ['drinking', 'place', 'مَشْرَب'],
  ])('%s into the %s mould makes %s', (r, m, word) => {
    expect(pour(root(r), mould(m)).word).toBe(word);
  });

  it('marks which sockets hold the root, in order', () => {
    const { slots } = pour(root('writing'), mould('doneTo'));
    expect(slots.filter((s) => s.root).map((s) => s.text.charAt(0))).toEqual(['ك', 'ت', 'ب']);
    expect(slots.map((s) => s.text).join('')).toBe('مَكْتُوب');
  });

  it('has a meaning for every root in every mould', () => {
    for (const r of ROOTS) for (const m of MOULDS) expect(r.meanings[m.id]).toBeTruthy();
  });
});
