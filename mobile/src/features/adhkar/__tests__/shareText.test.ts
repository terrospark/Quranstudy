import { HISN } from '../hisn.generated';
import { dhikrShareText, type ShareTextOptions } from '../shareText';
import type { HisnItem } from '../types';

// Placeholders stand for the book's Arabic: only where they land matters here.
const base: ShareTextOptions = {
  arabicInterface: false,
  showTranslit: true,
  showMeaning: true,
  quranLabel: (key) => `Quran · ${key}`,
  signature: '— Jariya',
};
const item = (parts: HisnItem['parts'], source?: HisnItem['source']): HisnItem => ({ id: 1, count: 1, parts, ...(source ? { source } : {}) }) as HisnItem;
const text = { kind: 'text', ar: 'AR1', en: 'Meaning one.', translit: 'Sound one' } as const;

describe('the text a dhikr copies', () => {
  it('puts the Arabic, transliteration and meaning, then the reference, then the signature', () => {
    const out = dhikrShareText(item([text], { en: 'Al-Bukhari 1/2', ar: 'AR-REF' }), base);
    expect(out).toBe('AR1\nSound one\nMeaning one.\n\nAl-Bukhari 1/2\n\n— Jariya');
  });

  it('gives the book’s Arabic reference in the Arabic interface, falling back to the English one', () => {
    const it1 = item([text], { en: 'Al-Bukhari 1/2', ar: 'AR-REF' });
    expect(dhikrShareText(it1, { ...base, arabicInterface: true })).toContain('AR-REF');
    expect(dhikrShareText(it1, { ...base, arabicInterface: true })).not.toContain('Al-Bukhari');
    expect(dhikrShareText(item([text], { en: 'Muslim 3' }), { ...base, arabicInterface: true })).toContain('Muslim 3');
    expect(dhikrShareText(item([text], { ar: 'AR-ONLY' }), base)).toContain('AR-ONLY');
  });

  it('copies what the page shows: no transliteration or meaning that is hidden', () => {
    const out = dhikrShareText(item([text]), { ...base, showTranslit: false, showMeaning: false });
    expect(out).toBe('AR1\n\n— Jariya');
  });

  it('skips a part with nothing to say, and has no reference line when the book gives none', () => {
    const out = dhikrShareText(item([{ kind: 'text', ar: '', en: '', translit: null }, text]), base);
    expect(out).toBe('AR1\nSound one\nMeaning one.\n\n— Jariya');
  });

  it('names a passage of the Quran by its reference alone, never copying it', () => {
    const out = dhikrShareText(
      item([text, { kind: 'quran', chapter: 2, from: 255, to: 255 }, { kind: 'quran', chapter: 2, from: 285, to: 286 }, { kind: 'basmala' }, { kind: 'read', surahs: [112, 113, 114] }]),
      base,
    );
    expect(out).toBe('AR1\nSound one\nMeaning one.\n\nQuran · 2:255\n\nQuran · 2:285–286\n\nQuran · 112, 113, 114\n\n— Jariya');
  });

  it('copies a Quran-only dhikr of the book as references and the signature alone', () => {
    const quranOnly = HISN.flatMap((c) => c.items).find((i) => i.parts.every((p) => p.kind === 'quran'))!;
    const out = dhikrShareText(quranOnly, base);
    for (const line of out.split('\n').filter(Boolean)) expect(line).toMatch(/^(Quran · \d|— Jariya|.*\d)/);
    expect(out).not.toMatch(/[\u0600-\u06FF]/);
  });

  it('never puts Quran Arabic into a mixed dhikr: only its own text parts carry Arabic', () => {
    for (const i of HISN.flatMap((c) => c.items).filter((x) => x.parts.some((p) => p.kind === 'quran'))) {
      const out = dhikrShareText(i, { ...base, showTranslit: false, showMeaning: false });
      const own = i.parts.flatMap((p) => (p.kind === 'text' ? [p.ar.trim()] : [])).join('');
      const arabicIn = (out.match(/[\u0600-\u06FF]+/g) ?? []).join('');
      // Whatever Arabic the copy holds is the book's own du'a text or reference, not the Quran's.
      const refAr = (i.source?.ar ?? '').replace(/[^\u0600-\u06FF]/g, '');
      expect(arabicIn.replace(/[^\u0600-\u06FF]/g, '')).toBe(own.replace(/[^\u0600-\u06FF]/g, '') + (i.source?.en ? '' : refAr));
    }
  });
});
