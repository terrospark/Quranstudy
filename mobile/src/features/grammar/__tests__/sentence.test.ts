import { ROUTE } from '../route';
import { SENTENCE, sentenceAt, stopAdds } from '../sentence';

const at = (id: string) => sentenceAt(id);
const text = (id: string) => at(id).parts.map((p) => p.ar).join(' ');

describe('the sentence that grows along the route', () => {
  it('starts with “This is a book” at chapter 1', () => {
    expect(text('b1-01')).toBe('هَذَا كِتَابٌ');
    expect(at('b1-01').english).toBe('This is a book.');
    expect(at('b1-01').parts.every((p) => p.fresh)).toBe(true);
  });

  it('keeps the latest sentence through chapters that add nothing to it', () => {
    expect(text('b1-06')).toBe(text('b1-05'));
    expect(at('b1-06').from).toBe('b1-05');
    expect(at('b1-06').parts.some((p) => p.fresh)).toBe(true);
  });

  it('ends as “There are three new books on the desk” from counting onwards', () => {
    expect(text('b1-19')).toBe('عَلَى الْمَكْتَبِ ثَلَاثَةُ كُتُبٍ جَدِيدَةٍ');
    expect(text('b1-23')).toBe(text('b1-19'));
  });

  it('marks only the words that chapter brought as fresh', () => {
    expect(at('b1-04a').parts.filter((p) => p.fresh).map((p) => p.ar)).toEqual(['فِي الْبَيْتِ']);
    expect(at('b1-09').parts.filter((p) => p.fresh).map((p) => p.ar)).toEqual(['الْجَدِيدُ']);
  });

  it('is tied to real chapters, in route order, and says in English what each one added', () => {
    const ids = ROUTE.map((w) => w.id);
    const order = SENTENCE.map((s) => ids.indexOf(s.from));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    for (const s of SENTENCE) {
      expect(s.added.trim()).not.toBe('');
      expect(/[؀-ۿ]/.test(s.added + s.english)).toBe(false);
      expect(s.parts.some((p) => p.fresh)).toBe(true);
    }
  });

  it('knows which stops add to the sentence', () => {
    expect(stopAdds('b1-01')).toBe(true);
    expect(stopAdds('b1-06')).toBe(false);
    expect(ROUTE.filter((w) => stopAdds(w.id))).toHaveLength(SENTENCE.length);
  });

  it('falls back to the first sentence for an unknown stop', () => {
    expect(text('nope')).toBe('هَذَا كِتَابٌ');
  });
});
