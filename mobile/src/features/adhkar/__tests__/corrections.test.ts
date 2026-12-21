import correctionFile from '../../../../scripts/hisn/corrections.json';
import {
  applyCorrections,
  checkCorrections,
  correctParts,
  type Correction,
} from '../../../../scripts/hisn/corrections';
import { quranSpans, tidyTitle } from '../../../../scripts/hisn/transform';

const fix = (over: Partial<Correction>): Correction => ({
  item: 1,
  chapter: 1,
  field: 'en',
  old: 'angles',
  new: 'angels',
  why: 'typo',
  confidence: 'high',
  approved: true,
  ...over,
});
const all = () => true;
const approvedOnly = (c: Correction) => c.approved;

describe('applyCorrections', () => {
  it('replaces the one place the old text stands', () => {
    expect(applyCorrections('the angles praise', [fix({})], all)).toEqual({ text: 'the angels praise', errors: [] });
  });

  it('leaves an unapproved correction out but still checks it matches', () => {
    const pending = fix({ approved: false });
    expect(applyCorrections('the angles praise', [pending], approvedOnly)).toEqual({ text: 'the angles praise', errors: [] });
    expect(applyCorrections('the angels praise', [pending], approvedOnly).errors[0]).toMatch(/no longer matches/);
  });

  it('refuses an old text that stands in two places unless told to replace all', () => {
    const text = 'angles and angles';
    expect(applyCorrections(text, [fix({})], all).errors[0]).toMatch(/matches 2 places/);
    expect(applyCorrections(text, [fix({ all: true })], all).text).toBe('angels and angels');
  });

  it('applies in order, each to the text the one before left', () => {
    const list = [fix({ old: 'a b', new: 'a c' }), fix({ old: 'a c', new: 'a d' })];
    expect(applyCorrections('x a b', list, all).text).toBe('x a d');
  });

  it('takes the new text literally, even with $ in it', () => {
    expect(applyCorrections('cost', [fix({ old: 'cost', new: '$& $1' })], all).text).toBe('$& $1');
  });
});

describe('correctParts', () => {
  const parts = [
    { ar: 'قَبْلُ', en: 'the angles', translit: null },
    { ar: 'بَعْدُ', en: 'after', translit: 'baAAd' },
  ];

  it('carries a correction into the text part that holds it', () => {
    const r = correctParts(parts, [fix({})], all);
    expect(r.errors).toEqual([]);
    expect(r.parts[0]!.en).toBe('the angels');
    expect(parts[0]!.en).toBe('the angles');
  });

  it('reports a correction that falls in no text part', () => {
    expect(correctParts(parts, [fix({ old: 'missing' })], all).errors[0]).toMatch(/none of its text parts/);
  });

  it('skips a correction that is not applied', () => {
    expect(correctParts(parts, [fix({ old: 'missing', approved: false })], approvedOnly)).toEqual({ parts, errors: [] });
  });
});

describe('checkCorrections', () => {
  it('accepts a well-formed list', () => {
    expect(checkCorrections([fix({}), fix({ item: undefined, field: 'titleAr', old: 'x', new: 'y' })])).toEqual([]);
  });

  it('names what is wrong with an entry', () => {
    const errs = checkCorrections([fix({ field: 'titleAr' }), fix({ new: 'angles' }), fix({ why: ' ' }), { chapter: 2 }]);
    expect(errs.join('\n')).toMatch(/field must be one of ar, en, translit/);
    expect(errs.join('\n')).toMatch(/old and new are the same/);
    expect(errs.join('\n')).toMatch(/say why/);
    expect(errs.join('\n')).toMatch(/approved must be true or false/);
    expect(checkCorrections({})).toHaveLength(1);
  });
});

describe('the corrections file', () => {
  const list = correctionFile.corrections as Correction[];

  it('is well formed', () => {
    expect(checkCorrections(list)).toEqual([]);
  });

  it('never corrects Quran wording', () => {
    for (const c of list) {
      expect(`${c.old}${c.new}`).not.toMatch(/[﴿﴾]/);
      if (c.field === 'ar') expect(quranSpans(c.new)).toEqual([]);
    }
  });

  it('has no two entries for the same text in the same field', () => {
    const keys = list.map((c) => `${c.item ?? `c${c.chapter}`}|${c.field}|${c.old}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('tidyTitle', () => {
  it('turns presentation-form letters into ordinary ones', () => {
    // ﺗﻬ and ﻟﻤﺠ are the forms the source pasted in; search and fonts need the plain letters.
    expect(tidyTitle('\uFE97\uFEECنئة')).toBe('تهنئة');
    expect(tidyTitle('ا\uFEDF\uFEE4\uFEA0لس')).toBe('المجلس');
  });

  it('keeps ﷺ, which the book means', () => {
    expect(tidyTitle('النبي ﷺ')).toBe('النبي ﷺ');
  });

  it('joins a cut-off و to its word and drops a space before ؟ or ،', () => {
    expect(tidyTitle('الاستغفار و التوبة')).toBe('الاستغفار والتوبة');
    expect(tidyTitle('التسبيح و التحميد ، و التهليل')).toBe('التسبيح والتحميد، والتهليل');
    expect(tidyTitle('الحج أو العمرة ؟')).toBe('الحج أو العمرة؟');
  });

  it('leaves a word that merely starts with و alone', () => {
    expect(tidyTitle('دعاء الوسوسة ووساوسه')).toBe('دعاء الوسوسة ووساوسه');
  });
});
