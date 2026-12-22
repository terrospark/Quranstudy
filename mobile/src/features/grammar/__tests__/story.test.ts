import { CHAPTERS } from '../chapters';
import { arabicWords, shapes, unmarked } from '../content/check';
import { lessonPages, splitRuns, withAgain } from '../pages';
import { ROUTE } from '../route';
import { STORY, storyBefore, storyOf } from '../story';

const climb = ROUTE.filter((w) => !w.id.startsWith('g-'));

describe('the family story', () => {
  it('has two lines for every rung of Levels 1 to 3, and none in the Ground', () => {
    expect(climb.filter((w) => storyOf(w.id)?.length !== 2).map((w) => w.id)).toEqual([]);
    expect(Object.keys(STORY).sort()).toEqual(climb.map((w) => w.id).sort());
    expect(storyOf('g-01')).toBeNull();
  });

  it('is fully vowelled', () => {
    const bare = Object.entries(STORY).flatMap(([id, lines]) =>
      lines.flatMap((l) => arabicWords(l.ar).filter((w) => unmarked(w).length).map((w) => `${id} ${w}`)),
    );
    expect(bare).toEqual([]);
  });

  it('uses no word before a rung has taught it', () => {
    const known = new Set<string>();
    const early: string[] = [];
    for (const w of ROUTE) {
      const c = CHAPTERS.find((x) => x.id === w.id)!;
      const taught = [...c.words, ...c.examples].map((x) => x.ar);
      const runs = c.teach.flatMap((p) => splitRuns(p).filter((r) => r.ar).map((r) => r.text));
      for (const line of [...taught, ...runs]) for (const word of arabicWords(line)) for (const f of shapes(word)) known.add(f);
      for (const l of storyOf(w.id) ?? [])
        for (const word of arabicWords(l.ar)) if (!shapes(word).some((f) => known.has(f))) early.push(`${w.id} ${word}`);
    }
    expect(early).toEqual([]);
  });

  it('never says the same line twice', () => {
    const all = Object.values(STORY).flatMap((lines) => lines.map((l) => l.ar));
    expect(new Set(all).size).toBe(all.length);
  });

  it('gives what came before in the ladder’s order', () => {
    expect(storyBefore('b1-01')).toEqual([]);
    expect(storyBefore('b1-03')).toEqual([...storyOf('b1-01')!, ...storyOf('b1-02')!]);
    expect(storyBefore('b3-34')).toHaveLength((climb.length - 1) * 2);
    expect(storyBefore('nowhere')).toEqual([]);
  });
});

describe('the story page', () => {
  it('comes after the questions and before the Quran pages', () => {
    const kinds = lessonPages('b1-03').map((p) => p.kind);
    expect(kinds.filter((k) => k === 'story')).toHaveLength(1);
    expect(kinds.lastIndexOf('drill')).toBeLessThan(kinds.indexOf('story'));
    expect(kinds.indexOf('story')).toBeLessThan(kinds.findIndex((k) => k === 'quranWords' || k === 'ayah'));
    expect(lessonPages('g-01').some((p) => p.kind === 'story')).toBe(false);
  });

  it('stays after the questions that come back', () => {
    const pages = lessonPages('b1-03');
    const drill = pages.find((p) => p.kind === 'drill')!;
    const kinds = withAgain(pages, [drill.kind === 'drill' ? drill.drill.id : '']).map((p) => p.kind);
    expect(kinds.lastIndexOf('drill')).toBeLessThan(kinds.indexOf('story'));
  });
});
