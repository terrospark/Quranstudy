import { VERSE_COUNTS } from '../../progress/quranIndex';
import { MUSHAF_BISMILLAH } from '../../reader/basmala';
import { normaliseForCompare } from '../arabicFold';
import { HISN, HISN_SOURCE } from '../hisn.generated';
import type { AdhkarSlot, HisnCount, HisnItem } from '../types';

const SLOTS: AdhkarSlot[] = ['morning', 'evening', 'fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const items = HISN.flatMap((c) => c.items);
const parts = items.flatMap((it) => it.parts);
const textParts = parts.filter((p) => p.kind === 'text');
const quranParts = parts.filter((p) => p.kind === 'quran');

/** Item at `position` (1-based) in chapter `chapter`, as the book lists it. */
const at = (chapter: number, position: number): HisnItem => {
  const c = HISN.find((x) => x.id === chapter);
  if (!c) throw new Error(`no chapter ${chapter}`);
  return c.items[position - 1]!;
};
const steps = (c: HisnCount) => (Array.isArray(c) ? c : [c]);

describe('bundled Hisn al-Muslim', () => {
  it('has every chapter and item of the snapshot, in book order', () => {
    expect(HISN).toHaveLength(132);
    expect(items).toHaveLength(267);
    expect(new Set(HISN.map((c) => c.id)).size).toBe(132);
    expect(new Set(items.map((it) => it.id)).size).toBe(267);
    HISN.slice(1).forEach((c, i) => expect(c.book).toBeGreaterThan(HISN[i]!.book));
  });

  it('was built with every Quran reference verified against QF', () => {
    expect(HISN_SOURCE.quranVerified).toBe(true);
    expect(HISN_SOURCE.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('gives every chapter both titles', () => {
    for (const c of HISN) {
      expect(c.titleAr).not.toBe('');
      expect(c.titleEn).not.toBe('');
    }
  });

  it('keeps Quran out of text parts, and text parts clean', () => {
    for (const p of textParts) {
      const all = p.ar + p.en + (p.translit ?? '');
      expect(all).not.toMatch(/[﴿﴾]/);
      // A line break is allowed only where a bracketed note follows the meaning (splitBracketedNote).
      expect(all).not.toMatch(/[\u0000-\u0009\u000B-\u001F\u007F\uFEFF]/);
      expect(p.ar).not.toContain('\n');
      for (const line of [p.en, p.translit ?? ''].flatMap((x) => x.split('\n').slice(1))) expect(line).toMatch(/^\(.*\)$/);
      // A part is the book's Arabic, or (once, in 25:5) a note the source gives in English alone.
      expect(p.ar.trim() || p.en.trim()).not.toBe('');
      expect(p.translit ?? '').not.toContain('AA');
      expect(p.en).not.toContain('AA');
    }
  });

  it('leaves no unpartnered bracket at the cuts of items with a Quran part', () => {
    const balanced = (s: string) =>
      [...s].reduce((depth, ch) => (depth < 0 ? depth : depth + (ch === '(' ? 1 : ch === ')' ? -1 : 0)), 0) === 0;
    for (const it of items.filter((x) => x.parts.some((p) => p.kind !== 'text')))
      for (const p of it.parts)
        if (p.kind === 'text') for (const s of [p.ar, p.en, p.translit ?? '']) expect([it.id, s, balanced(s)]).toEqual([it.id, s, true]);
  });

  it('never types the basmala as a du\u2019a: no text part folds to it or holds it (ADR 0023, R17)', () => {
    const basmala = normaliseForCompare(MUSHAF_BISMILLAH);
    expect(basmala.length).toBeGreaterThan(10);
    for (const p of textParts) {
      expect([p.ar, normaliseForCompare(p.ar)]).not.toEqual([p.ar, basmala]);
      expect([p.ar, normaliseForCompare(p.ar).includes(basmala)]).toEqual([p.ar, false]);
    }
  });

  it('draws the basmala as a basmala part right before the first ayah of the surah it opens', () => {
    for (const [chapter, position] of [[25, 5], [27, 2], [28, 1]] as const) {
      const ps = at(chapter, position).parts;
      const opened = ps.flatMap((p, i) => (p.kind === 'basmala' ? [ps[i + 1]] : []));
      expect(opened.map((q) => q?.kind === 'quran' && `${q.chapter}:${q.from}`)).toEqual(['112:1', '113:1', '114:1']);
    }
    expect(parts.filter((p) => p.kind === 'basmala')).toHaveLength(9);
    for (const it of items)
      it.parts.forEach((p, i) => {
        if (p.kind !== 'basmala') return;
        const next = it.parts[i + 1];
        expect(next?.kind === 'quran' && next.from === 1 && next.fromWord === undefined).toBe(true);
      });
  });

  it('keeps the ta\u2019awwudh before Ayat al-Kursi as the book\u2019s text, since it is not Quran wording', () => {
    const [first, second] = at(27, 1).parts;
    expect(first?.kind).toBe('text');
    expect(second).toMatchObject({ kind: 'quran', chapter: 2, from: 255, to: 255 });
  });

  it('makes every quran part a valid verse range', () => {
    for (const p of quranParts) {
      expect(p.chapter).toBeGreaterThanOrEqual(1);
      expect(p.chapter).toBeLessThanOrEqual(114);
      expect(p.from).toBeGreaterThanOrEqual(1);
      expect(p.to).toBeGreaterThanOrEqual(p.from);
      expect(p.to).toBeLessThanOrEqual(VERSE_COUNTS[p.chapter - 1]!);
      if (p.fromWord !== undefined && p.toWord !== undefined) expect(p.fromWord).toBeLessThanOrEqual(p.toWord);
    }
  });

  it('gives every item a count of at least 1 per step', () => {
    for (const it of items) {
      for (const n of steps(it.count)) expect(n).toBeGreaterThanOrEqual(1);
      for (const [slot, c] of Object.entries(it.countBySlot ?? {})) {
        expect(SLOTS).toContain(slot);
        for (const n of steps(c!)) expect(n).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('has Quran references in exactly the 16 mapped items', () => {
    const withQuran = HISN.flatMap((c) =>
      c.items.flatMap((it, i) => (it.parts.some((p) => p.kind !== 'text') ? [`${c.id}:${i + 1}`] : [])),
    );
    expect(withQuran.sort()).toEqual(
      ['1:4', '21:1', '25:5', '25:6', '26:1', '27:1', '27:2', '28:1', '28:2', '28:3', '28:12', '40:3', '95:1', '96:1', '117:1', '118:1'].sort(),
    );
  });

  it('marks chapter 27’s morning-only and evening-only items', () => {
    const c27 = HISN.find((c) => c.id === 27)!.items;
    expect(c27.filter((it) => it.slots?.join() === 'evening')).toHaveLength(1);
    expect(c27.filter((it) => it.slots?.join() === 'morning')).toHaveLength(3);
    expect(at(27, 23).slots).toEqual(['evening']);
    expect(at(27, 19).slots).toEqual(['morning']);
  });

  it('marks the after-salah items the book ties to Fajr and Maghrib, and nothing else', () => {
    expect(at(25, 7).slots).toEqual(['fajr', 'maghrib']);
    expect(at(25, 8).slots).toEqual(['fajr']);
    const slotted = HISN.flatMap((c) => c.items.flatMap((it, i) => (it.slots ? [`${c.id}:${i + 1}`] : [])));
    expect(slotted.sort()).toEqual(['25:7', '25:8', '27:19', '27:20', '27:21', '27:23'].sort());
    for (const it of items) for (const s of it.slots ?? []) expect(SLOTS).toContain(s);
  });

  it('never shows an English meaning as a transliteration', () => {
    const fold = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, ' ').trim();
    const meanings = new Set(textParts.map((p) => fold(p.en)).filter((s) => s.length > 20));
    for (const p of textParts) if (p.translit) expect(meanings.has(fold(p.translit))).toBe(false);
    // 35:4's source "transliteration" is the meaning of 35:3; 27:3's transliterates the evening
    // wording under the morning Arabic. Neither is shown (translit-dropped.json).
    expect(at(35, 4).parts).toEqual([expect.objectContaining({ kind: 'text', translit: null })]);
    expect(at(27, 3).parts).toEqual([expect.objectContaining({ kind: 'text', translit: null })]);
    expect(at(35, 3).parts).toEqual([expect.objectContaining({ translit: expect.stringContaining('La ilaha illa anta') })]);
  });

  it('writes the Companions’ names with a capital after ʿayn', () => {
    const english = textParts.map((p) => p.en).join('\n');
    // (A word like rakʿas keeps its lower case: only a name that begins with ʿayn is capitalised.)
    expect(english).not.toMatch(/(^|[^A-Za-z])ʿ(abdullah|umar|aishah|abbas|arafah|amr|as)\b/m);
    expect(english).not.toMatch(/Aa\.?ishah/);
    for (const name of ['ʿAbdullah', 'ʿUmar', 'ʿAishah', 'ʿAbbas', 'ʿArafah', 'ʿAmr', 'Al-ʿAs', 'Kaʿbah', 'Saʿd']) expect(english).toContain(name);
  });

  it('puts the note on how often to recite the three surahs before them', () => {
    const p = at(25, 5).parts;
    expect(p[0]).toEqual({ kind: 'text', ar: '', en: expect.stringContaining('thrice after the Fajr and Maghrib prayers'), translit: null });
    expect(p.at(-1)).toEqual({ kind: 'text', ar: expect.stringMatching(/صَلاَةٍ/), en: '', translit: null });
    // No other text part is without its Arabic.
    expect(textParts.filter((t) => !t.ar.trim())).toHaveLength(1);
  });

  it('applies the count overrides', () => {
    expect(at(27, 9).count).toBe(7);
    expect(at(28, 8).count).toEqual([33, 33, 34]);
    expect(at(25, 4).count).toEqual([33, 33, 33, 1]);
    expect(at(25, 5).count).toBe(1);
    expect(at(25, 5).countBySlot).toEqual({ fajr: 3, maghrib: 3 });
    expect(at(49, 2).count).toBe(7);
    expect(at(25, 2).count).toEqual([3, 1]);
    expect(at(16, 5).count).toEqual([3, 1]);
  });
});
