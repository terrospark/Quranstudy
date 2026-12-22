import { CHAPTERS, chapterFor } from '../chapters';
import { arabicWords, shapes } from '../content/check';
import { splitRuns } from '../pages';
import { PRACTICE, type Drill } from '../practice';
import { QUESTION_PLACE } from '../questionPlace';
import { ROUTE } from '../route';

const GAP = 'ـــ';
/** The Arabic a Learner has to understand to answer: the line, with the right option in its gap. */
const needed = (d: Drill) => {
  const right = d.optionsAr ? d.options[d.answer] : '';
  return d.ar?.includes(GAP) ? d.ar.replace(GAP, right) : `${d.ar ?? ''} ${right}`;
};

/** Every question asked before a word it needs, with rungs climbed in order. */
function tooEarly(places: Readonly<Record<string, readonly number[]>>, withWords = true): string[] {
  const known = new Set<string>();
  const learn = (line: string) => arabicWords(line).forEach((w) => shapes(w).forEach((f) => known.add(f)));
  const out: string[] = [];
  for (const { id } of ROUTE) {
    const c = chapterFor(id);
    if (!c) continue;
    if (withWords) c.words.forEach((w) => learn(w.ar));
    c.teach.forEach((text, idea) => {
      splitRuns(text).filter((r) => r.ar).forEach((r) => learn(r.text));
      (PRACTICE[id] ?? []).forEach((d, k) => {
        if (places[id]?.[k] !== idea) return;
        for (const w of arabicWords(needed(d))) if (!shapes(w).some((f) => known.has(f))) out.push(`${d.id} ${w}`);
      });
    });
  }
  return out;
}

describe('QUESTION_PLACE', () => {
  it('has one real idea, or -1, for every question of every rung', () => {
    for (const c of CHAPTERS) {
      const own = PRACTICE[c.id] ?? [];
      expect([c.id, (QUESTION_PLACE[c.id] ?? []).length]).toEqual([c.id, own.length]);
      for (const at of QUESTION_PLACE[c.id] ?? []) {
        expect(at).toBeGreaterThanOrEqual(-1);
        expect(at).toBeLessThan(c.teach.length);
      }
    }
    expect(Object.keys(QUESTION_PLACE).filter((id) => !chapterFor(id))).toEqual([]);
  });

  it('never asks for a word before the rung has shown it', () => {
    expect(tooEarly(QUESTION_PLACE)).toEqual([]);
  });

  it('would notice a question that comes too early', () => {
    expect(tooEarly(QUESTION_PLACE, false).length).toBeGreaterThan(20);
  });

  it('leaves almost no question without an idea', () => {
    expect(Object.values(QUESTION_PLACE).flat().filter((at) => at < 0).length).toBeLessThanOrEqual(5);
  });
});
