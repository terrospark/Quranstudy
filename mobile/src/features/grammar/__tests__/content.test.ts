import { CHAPTERS } from '../chapters';
import { arabicWords, shapes, unmarked } from '../content/check';
import { GROUND_PRACTICE } from '../content/groundPractice';
import { LEVEL1_PRACTICE } from '../content/level1Practice';
import { LEVEL2_PRACTICE } from '../content/level2';
import { LEVEL3_PRACTICE } from '../content/level3';
import { splitRuns } from '../pages';
import { PRACTICE } from '../practice';
import { ROUTE } from '../route';

const chapter = (id: string) => CHAPTERS.find((c) => c.id === id)!;
/** The Arabic set inside a rung's explanation. */
const taughtRuns = (id: string) =>
  chapter(id).teach.flatMap((p) => splitRuns(p).filter((r) => r.ar).map((r) => r.text));
const drillArabic = (id: string) => (PRACTICE[id] ?? []).flatMap((d) => [d.ar ?? '', ...(d.optionsAr ? d.options : [])]);

/** What a machine can hold about the ladder's Arabic. It does not replace a teacher's reading. */
describe('the ladder’s Arabic', () => {
  it('is fully vowelled: no letter of a word is left without its mark', () => {
    const bare: string[] = [];
    for (const w of ROUTE) {
      const c = chapter(w.id);
      const lines = [...c.words.map((x) => x.ar), ...c.examples.map((x) => x.ar), ...taughtRuns(w.id), ...drillArabic(w.id)];
      for (const line of lines)
        for (const word of arabicWords(line)) if (unmarked(word).length) bare.push(`${w.id} ${word}`);
    }
    expect(bare).toEqual([]);
  });

  it('uses no word in an example or a right answer before a rung has taught it', () => {
    const known = new Set<string>();
    const early: string[] = [];
    for (const w of ROUTE) {
      const c = chapter(w.id);
      for (const line of [...c.words.map((x) => x.ar), ...taughtRuns(w.id)])
        for (const word of arabicWords(line)) for (const f of shapes(word)) known.add(f);
      const used = [
        ...c.examples.map((x) => x.ar),
        ...(PRACTICE[w.id] ?? []).flatMap((d) => [d.ar ?? '', ...(d.optionsAr ? [d.options[d.answer]] : [])]),
      ];
      for (const line of used)
        for (const word of arabicWords(line)) if (!shapes(word).some((f) => known.has(f))) early.push(`${w.id} ${word}`);
    }
    expect(early).toEqual([]);
  });

  it('gives every rung that is not a look-back at least five questions of its own', () => {
    for (const w of ROUTE) if (!w.review) expect([w.id, (PRACTICE[w.id] ?? []).length >= 5]).toEqual([w.id, true]);
  });

  it('keeps the right answer right when the options are moved round, and does not leave it always first', () => {
    const written = { ...GROUND_PRACTICE, ...LEVEL1_PRACTICE, ...LEVEL2_PRACTICE, ...LEVEL3_PRACTICE };
    const at = [0, 0, 0];
    for (const [id, drills] of Object.entries(written))
      drills.forEach((raw, i) => {
        const shown = PRACTICE[id][i];
        expect([id, i, shown.options[shown.answer]]).toEqual([id, i, raw.options[raw.answer]]);
        expect([id, i, [...shown.options].sort()]).toEqual([id, i, [...raw.options].sort()]);
        expect([id, i, new Set(raw.options).size]).toEqual([id, i, raw.options.length]);
        at[shown.answer] += 1;
      });
    const all = at[0] + at[1] + at[2];
    for (const n of at) expect(n).toBeGreaterThan(all / 5);
  });
});

describe('the checks themselves', () => {
  it('unmarked finds a bare letter and allows long vowels, al- before a sun letter and single letters', () => {
    expect(unmarked('كِتَابٌ')).toEqual([]);
    expect(unmarked('كِتابٌ')).toEqual(['ت']);
    expect(unmarked('الشَّمْسُ')).toEqual([]);
    expect(unmarked('نُورٌ')).toEqual([]);
    expect(unmarked('ب')).toEqual([]);
  });

  it('shapes ties a word to itself with a prefix or an ending, not to another word', () => {
    const known = new Set(shapes('كِتَابٌ'));
    expect(shapes('كِتَابُهُ').some((f) => known.has(f))).toBe(true);
    expect(shapes('وَكِتَابٌ').some((f) => known.has(f))).toBe(true);
    expect(shapes('قَلَمٌ').some((f) => known.has(f))).toBe(false);
  });
});
