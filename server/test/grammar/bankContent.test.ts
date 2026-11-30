import { describe, expect, it } from 'vitest';
import { loadGrammarBank } from '../../src/grammar/bank.js';

const bank = loadGrammarBank();
const topicsAt = (level: 'beginner' | 'intermediate') =>
  bank.topics.filter((t) => t.level === level).map((t) => t.id);
const handItems = (topic: string) =>
  bank.items.filter((i) => i.topic === topic && !i.id.startsWith('q.'));

describe.each([
  { level: 'beginner' as const, name: 'Beginner', count: 7 },
  { level: 'intermediate' as const, name: 'Intermediate', count: 6 },
])('grammar bank content: $name topics', ({ level, count }) => {
  const topics = topicsAt(level);

  it(`has the ${count} topics of its level`, () => {
    expect(topics).toHaveLength(count);
  });

  describe.each(topics)('%s', (topic) => {
    const items = handItems(topic);

    it('has 12-15 hand-authored items', () => {
      expect(items.length).toBeGreaterThanOrEqual(12);
      expect(items.length).toBeLessThanOrEqual(15);
    });

    it('uses at least 3 of the 5 item types', () => {
      expect(new Set(items.map((i) => i.type)).size).toBeGreaterThanOrEqual(3);
    });

    it('has at least 3 Quran-sourced items', () => {
      expect(items.filter((i) => i.source.kind === 'quran').length).toBeGreaterThanOrEqual(3);
    });

    it('marks exactly one blank in every choose_ending item', () => {
      for (const i of items) {
        if (i.type === 'choose_ending') expect(i.arabic.split('____')).toHaveLength(2);
      }
    });

    it('has no repeated tokens in build_sentence items', () => {
      for (const i of items) {
        if (i.type === 'build_sentence') expect(new Set(i.tokens).size).toBe(i.tokens.length);
      }
    });

    it('gives find_root options as three bare letters', () => {
      for (const i of items) {
        if (i.type === 'find_root') {
          for (const o of i.options) expect(o).toMatch(/^[ء-ي]{3}$/);
        }
      }
    });

    it('has each find_root answer letters in order inside the word', () => {
      for (const i of items) {
        if (i.type === 'find_root') {
          const bare = i.word.replace(/[^ء-ي]/g, '');
          const root = [...i.options[i.answer]!];
          let at = 0;
          for (const letter of root) {
            at = bare.indexOf(letter, at);
            expect(at, `${i.id}: ${letter} not found in order in ${i.word}`).toBeGreaterThanOrEqual(
              0,
            );
            at += 1;
          }
        }
      }
    });
  });
});
