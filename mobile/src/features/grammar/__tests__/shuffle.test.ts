import { PRACTICE, practiceFor } from '../practice';
import { ROUTE } from '../route';
import { mixed, seedOf, shuffled } from '../shuffle';

/** How far the right answer moves from one question to the next, as a share of all pairs. */
function commonestStep(sets: readonly (readonly { options: readonly string[]; answer: number }[])[]) {
  const steps = [0, 0, 0];
  for (const drills of sets)
    for (let i = 1; i < drills.length; i++) {
      if (drills[i].options.length !== 3 || drills[i - 1].options.length !== 3) continue;
      steps[(drills[i].answer - drills[i - 1].answer + 3) % 3] += 1;
    }
  return Math.max(...steps) / (steps[0] + steps[1] + steps[2]);
}

describe('where the right answer sits', () => {
  it('cannot be worked out from the question before it', () => {
    // By chance each step is a third. It used to be one step up, every time.
    expect(commonestStep(Object.values(PRACTICE))).toBeLessThan(0.45);
    expect(commonestStep(ROUTE.map((w) => practiceFor(w.id)))).toBeLessThan(0.45);
  });

  it('does not repeat one string of places from rung to rung', () => {
    const strings = Object.values(PRACTICE).map((d) => d.map((x) => x.answer).join(''));
    const most = Math.max(...strings.map((s) => strings.filter((t) => t === s).length));
    expect(most).toBeLessThan(strings.length / 8);
  });

  it('changes from one visit to the next, and the right answer stays right', () => {
    const drill = PRACTICE['b1-01'][0];
    const places = new Set(Array.from({ length: 40 }, (_, visit) => mixed(drill, seedOf(`${visit}`)).answer));
    expect(places.size).toBe(drill.options.length);
    for (let visit = 0; visit < 40; visit++) {
      const shown = mixed(drill, seedOf(`${visit}`));
      expect(shown.options[shown.answer]).toBe(drill.options[drill.answer]);
      expect([...shown.options].sort()).toEqual([...drill.options].sort());
    }
  });
});

describe('shuffled', () => {
  it('keeps every item, leaves the list it was given alone, and is the same for the same seed', () => {
    const items = [1, 2, 3, 4, 5, 6];
    expect(shuffled(items, 7)).toEqual(shuffled(items, 7));
    expect([...shuffled(items, 7)].sort()).toEqual(items);
    expect(items).toEqual([1, 2, 3, 4, 5, 6]);
  });
});
