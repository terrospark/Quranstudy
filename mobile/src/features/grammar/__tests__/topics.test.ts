import type { GrammarCatalog, GrammarItem, GrammarProgress, GrammarTopic } from '../../../api/grammar';
import { sourceCaption, topicRows } from '../topics';

const topic = (id: string, level: GrammarTopic['level'], order: number): GrammarTopic => ({
  id, level, order, title: id, arabicTerm: 'x', transliteration: 'x', rule: 'r',
  examples: [{ arabic: 'a', english: 'b' }, { arabic: 'a', english: 'b' }],
});
const item = (id: string, topicId: string): GrammarItem => ({
  id, topic: topicId, type: 'multiple_choice', prompt: 'p', explanation: 'e',
  source: { kind: 'invented' }, options: ['a', 'b'], answer: 0,
});
const catalogOf = (topics: GrammarTopic[], items: GrammarItem[]): GrammarCatalog => ({
  version: 1, topics, items, byId: new Map(items.map((i) => [i.id, i])),
});
const progressOf = (items: GrammarProgress['items'] = {}): GrammarProgress => ({ topics: {}, items });
const m = { state: 'mastered', dueOn: '2026-01-01' } as const;
const l = { state: 'learning', dueOn: '2026-01-01' } as const;

const topics = [topic('a', 'beginner', 1), topic('b', 'beginner', 2), topic('c', 'intermediate', 1)];

describe('topicRows', () => {
  it('splits by level in catalog order and counts per topic', () => {
    const catalog = catalogOf(topics, [item('a1', 'a'), item('a2', 'a'), item('a3', 'a'), item('b1', 'b'), item('c1', 'c')]);
    const rows = topicRows(catalog, progressOf({ a1: m, a2: l, c1: m }));
    expect(rows.beginner.map((r) => r.topic.id)).toEqual(['a', 'b']);
    expect(rows.intermediate.map((r) => r.topic.id)).toEqual(['c']);
    expect(rows.beginner[0]).toMatchObject({ total: 3, mastered: 1, learning: 1, started: true, complete: false });
    expect(rows.beginner[1]).toMatchObject({ total: 1, mastered: 0, learning: 0, started: false, complete: false });
    expect(rows.intermediate[0]).toMatchObject({ total: 1, mastered: 1, started: true, complete: true });
  });

  it('marks exactly one topic as next: the first incomplete one, across levels', () => {
    const catalog = catalogOf(topics, [item('a1', 'a'), item('b1', 'b'), item('c1', 'c')]);
    const rows = topicRows(catalog, progressOf({ a1: m }));
    const all = [...rows.beginner, ...rows.intermediate];
    expect(all.filter((r) => r.isNext).map((r) => r.topic.id)).toEqual(['b']);
  });

  it('moves next on to the intermediate level when beginner is done', () => {
    const catalog = catalogOf(topics, [item('a1', 'a'), item('b1', 'b'), item('c1', 'c')]);
    const rows = topicRows(catalog, progressOf({ a1: m, b1: m }));
    expect(rows.intermediate[0].isNext).toBe(true);
    expect(rows.beginner.some((r) => r.isNext)).toBe(false);
  });

  it('has no next when everything is complete', () => {
    const catalog = catalogOf(topics, [item('a1', 'a'), item('b1', 'b'), item('c1', 'c')]);
    const rows = topicRows(catalog, progressOf({ a1: m, b1: m, c1: m }));
    expect([...rows.beginner, ...rows.intermediate].some((r) => r.isNext)).toBe(false);
  });

  it('never calls a topic with no items complete, and it can still be next', () => {
    const catalog = catalogOf([topic('a', 'beginner', 1)], []);
    const [row] = topicRows(catalog, progressOf()).beginner;
    expect(row).toMatchObject({ total: 0, mastered: 0, complete: false, isNext: true });
  });

  it('ignores progress for items not in the catalog and items of unknown topics', () => {
    const catalog = catalogOf(topics, [item('a1', 'a'), item('z1', 'zzz')]);
    const rows = topicRows(catalog, progressOf({ a1: l, ghost: m, z1: m }));
    expect(rows.beginner[0]).toMatchObject({ total: 1, mastered: 0, learning: 1 });
    expect(rows.beginner[1]).toMatchObject({ total: 0, started: false });
    expect(rows.beginner.length + rows.intermediate.length).toBe(3);
  });
});

describe('sourceCaption', () => {
  it('uses the chapter name when given', () => {
    expect(sourceCaption({ kind: 'quran', chapter: 1, verse: 5 }, 'Al-Fatiha')).toBe('Al-Fatiha 1:5');
  });
  it('falls back to Surah when there is no name', () => {
    expect(sourceCaption({ kind: 'quran', chapter: 1, verse: 5 })).toBe('Surah 1:5');
    expect(sourceCaption({ kind: 'quran', chapter: 2, verse: 255 }, '')).toBe('Surah 2:255');
  });
  it('is null for invented sentences', () => {
    expect(sourceCaption({ kind: 'invented' }, 'Al-Fatiha')).toBeNull();
  });
});
