import { CHAPTERS } from '../chapters';
import { buildFrom, difference, goesOn, letters, spellFrom } from '../forms';
import { mixedTiles } from '../PutPage';

jest.mock('../speak', () => ({ speak: jest.fn(), stopSpeaking: jest.fn(), warm: jest.fn() }));

const tasks = CHAPTERS.flatMap((c) => [...buildFrom(c.id, c.examples), ...spellFrom(c.id, c.words)]);

describe('questions answered by making something', () => {
  it('keeps every letter with its own marks', () => {
    expect(letters('نَعَمْ')).toEqual(['نَ', 'عَ', 'مْ']);
    expect(letters('مُدَرِّسٌ')).toHaveLength(4);
  });

  it('cuts tiles that give back exactly the line the rung shows', () => {
    expect(tasks.length).toBeGreaterThan(150);
    for (const t of tasks) {
      const line = t.kind === 'spell' ? t.parts.join('') : t.parts.join(' ') + t.close;
      expect(line).toBe(t.ar.normalize('NFC').trim());
    }
  });

  it('never makes a tile of punctuation, and never gives the same id twice', () => {
    for (const t of tasks) for (const p of t.parts) expect(p).not.toMatch(/[.،؟!]/);
    expect(new Set(tasks.map((t) => t.id)).size).toBe(tasks.length);
  });

  it('never deals the tiles in the right order', () => {
    for (const t of tasks)
      for (const seed of [0, 1, 7, 99]) {
        const dealt = mixedTiles(t, seed);
        expect(dealt).not.toEqual([...t.parts]);
        expect([...dealt].sort()).toEqual([...t.parts].sort());
      }
  });

  it('accepts only a start of the right line', () => {
    const t = tasks.find((x) => x.id === 'b1-04a.build.1')!;
    expect(goesOn(t, t.parts.slice(0, 2))).toBe(true);
    expect(goesOn(t, [t.parts[1]])).toBe(false);
  });
});

describe('what sets a wrong option apart', () => {
  it('names only a difference that can be seen', () => {
    expect(difference('الْكِتَابُ', 'الْكِتَابٌ')).toBe('alTanwin');
    expect(difference('بَيْتٍ', 'بَيْتٌ')).toBe('ending');
    expect(difference('مَرِيضًا', 'مَرِيضٍ')).toBe('ending');
    expect(difference('كَبِيرٌ', 'الْكَبِيرُ')).toBe('al');
    expect(difference('كَبِيرَةٌ', 'كَبِيرٌ')).toBe('feminine');
    expect(difference('كَمْ', 'كُمْ')).toBe('vowels');
  });

  it('does not take the لْ of a command for "the"', () => {
    expect(difference('فَلْيَذْهَبْ', 'فَلِيَذْهَبُ')).not.toBe('al');
  });

  it('says nothing about two different words or a whole sentence', () => {
    expect(difference('كِتَابٌ', 'قَلَمٌ')).toBeNull();
    expect(difference('هَذَا كِتَابٌ', 'هَذَا قَلَمٌ')).toBeNull();
  });
});
