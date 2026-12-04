import { buildSteps, METHOD_SIZE, type MethodStep } from '../methods';

const keys = (n: number, surah = 2) => Array.from({ length: n }, (_, i) => `${surah}:${i + 1}`);
const stages = (steps: MethodStep[]) => steps.map((s) => s.stage);
const unique = (xs: string[]) => xs.filter((x, i) => xs.indexOf(x) === i);

describe('methods', () => {
  it('3x3 on three ayat: singles, then pairs, then all, then test', () => {
    const steps = buildSteps('threeByThree', keys(3));
    expect(unique(stages(steps))).toEqual([
      'single:2:1',
      'single:2:2',
      'single:2:3',
      'pair:1-2',
      'pair:2-3',
      'all:1-3',
      'test',
    ]);
    expect(steps.slice(0, 2)).toEqual([
      { kind: 'listen', verseKeys: ['2:1'], repeats: 3, look: true, stage: 'single:2:1' },
      { kind: 'repeat', verseKeys: ['2:1'], repeats: 3, look: true, stage: 'single:2:1' },
    ]);
    const pair = steps.find((s) => s.stage === 'pair:1-2')!;
    expect(pair).toEqual({
      kind: 'repeat',
      verseKeys: ['2:1', '2:2'],
      repeats: 3,
      look: false,
      stage: 'pair:1-2',
    });
    const all = steps.find((s) => s.stage === 'all:1-3')!;
    expect(all.verseKeys).toEqual(['2:1', '2:2', '2:3']);
    expect(all.look).toBe(false);
    expect(all.repeats).toBe(3);
  });

  it('3x3 on two ayat has one pair and no "all"', () => {
    const steps = buildSteps('threeByThree', keys(2));
    expect(unique(stages(steps))).toEqual(['single:2:1', 'single:2:2', 'pair:1-2', 'test']);
  });

  it('3x3 on one ayah has no pairs or all', () => {
    const steps = buildSteps('threeByThree', keys(1));
    expect(unique(stages(steps))).toEqual(['single:2:1', 'test']);
  });

  it('kuttab chains from the first ayah', () => {
    const steps = buildSteps('kuttab', keys(4));
    expect(unique(stages(steps))).toEqual([
      'single:2:1',
      'single:2:2',
      'single:2:3',
      'single:2:4',
      'chain:1-2',
      'chain:1-3',
      'chain:1-4',
      'test',
    ]);
    const chain = steps.find((s) => s.stage === 'chain:1-3')!;
    expect(chain).toEqual({
      kind: 'repeat',
      verseKeys: ['2:1', '2:2', '2:3'],
      repeats: 1,
      look: false,
      stage: 'chain:1-3',
    });
    const single = steps.filter((s) => s.stage === 'single:2:2');
    expect(single.map((s) => [s.kind, s.repeats, s.look])).toEqual([
      ['listen', 3, true],
      ['repeat', 3, true],
    ]);
  });

  it('kuttab on one ayah has no chain', () => {
    expect(unique(stages(buildSteps('kuttab', keys(1))))).toEqual(['single:2:1', 'test']);
  });

  it('counter is 6-4-4-6 per ayah with look alternating', () => {
    const steps = buildSteps('counter', keys(2));
    const first = steps.filter((s) => s.stage === 'single:2:1');
    expect(first.map((s) => [s.kind, s.repeats, s.look])).toEqual([
      ['repeat', 6, true],
      ['repeat', 4, false],
      ['repeat', 4, true],
      ['repeat', 6, false],
    ]);
    expect(steps).toHaveLength(2 * 4 + 1);
    expect(unique(stages(steps))).toEqual(['single:2:1', 'single:2:2', 'test']);
  });

  it("every step's verseKeys are in mushaf order", () => {
    const ids = ['threeByThree', 'kuttab', 'counter'] as const;
    for (const id of ids) {
      for (const n of [1, 2, 3, 5, 7]) {
        const all = keys(n);
        for (const step of buildSteps(id, all)) {
          const idx = step.verseKeys.map((k) => all.indexOf(k));
          expect(idx.every((i) => i >= 0)).toBe(true);
          expect(idx).toEqual([...idx].sort((a, b) => a - b));
          // contiguous
          idx.forEach((v, i) => i > 0 && expect(v).toBe(idx[i - 1] + 1));
        }
      }
    }
  });

  it('the last step is always the test, of all ayat, once', () => {
    for (const id of ['threeByThree', 'kuttab', 'counter'] as const) {
      const all = keys(4);
      const steps = buildSteps(id, all);
      const last = steps[steps.length - 1];
      expect(last).toEqual({ kind: 'test', verseKeys: all, repeats: 1, look: false, stage: 'test' });
      expect(steps.filter((s) => s.kind === 'test')).toHaveLength(1);
    }
  });

  it('no ayat gives no steps', () => {
    expect(buildSteps('threeByThree', [])).toEqual([]);
    expect(buildSteps('kuttab', [])).toEqual([]);
    expect(buildSteps('counter', [])).toEqual([]);
  });

  it('knows how many ayat each method takes', () => {
    expect(METHOD_SIZE).toEqual({ threeByThree: 3, kuttab: 5, counter: 1 });
  });
});
