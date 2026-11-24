import { describe, expect, it } from 'vitest';
import { loadGrammarBank } from '../../src/grammar/bank.js';

const bank = loadGrammarBank();
const beginner = bank.topics.filter((t) => t.level === 'beginner').map((t) => t.id);
const handItems = (topic: string) =>
  bank.items.filter((i) => i.topic === topic && !i.id.startsWith('q.'));

describe('grammar bank content: Beginner topics', () => {
  it('has the seven Beginner topics', () => {
    expect(beginner).toHaveLength(7);
  });

  describe.each(beginner)('%s', (topic) => {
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
  });
});
