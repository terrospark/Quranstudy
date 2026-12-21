// Corrections to the hisnmuslim.com source text (scripts/hisn/corrections.json).
//
// The snapshot is never edited by hand. Each correction names one item field (or one chapter title),
// the exact text it replaces, the replacement and why. A correction is applied only once a qualified
// reviewer has approved it (`approved: true`); `--preview-corrections` applies every entry, for a
// look before review. Every entry, approved or not, must still match the source text: if the source
// changes under it, the build fails so the correction is looked at again.

export type ItemField = 'ar' | 'en' | 'translit';
export type TitleField = 'titleAr' | 'titleEn';

export type Correction = {
  /** Global item id (absent for a chapter-title correction). */
  item?: number;
  chapter: number;
  field: ItemField | TitleField;
  old: string;
  new: string;
  /** Replace every occurrence instead of exactly one. */
  all?: boolean;
  why: string;
  confidence: 'high' | 'medium';
  approved: boolean;
};

const ITEM_FIELDS: readonly string[] = ['ar', 'en', 'translit'];
const TITLE_FIELDS: readonly string[] = ['titleAr', 'titleEn'];

/** Shape errors in the corrections file (empty when it is well formed). */
export function checkCorrections(list: unknown): string[] {
  if (!Array.isArray(list)) return ['corrections.json: "corrections" must be an array'];
  const errs: string[] = [];
  list.forEach((c: Partial<Correction>, i) => {
    const at = `correction ${i + 1}${c.item !== undefined ? ` (item ${c.item})` : ` (chapter ${c.chapter})`}`;
    if (typeof c.chapter !== 'number') errs.push(`${at}: needs a chapter`);
    if (c.item !== undefined && typeof c.item !== 'number') errs.push(`${at}: item must be a number`);
    const fields = c.item === undefined ? TITLE_FIELDS : ITEM_FIELDS;
    if (typeof c.field !== 'string' || !fields.includes(c.field)) errs.push(`${at}: field must be one of ${fields.join(', ')}`);
    if (typeof c.old !== 'string' || !c.old) errs.push(`${at}: old must be non-empty text`);
    if (typeof c.new !== 'string') errs.push(`${at}: new must be text`);
    if (c.old === c.new) errs.push(`${at}: old and new are the same`);
    if (typeof c.why !== 'string' || !c.why.trim()) errs.push(`${at}: say why`);
    if (c.confidence !== 'high' && c.confidence !== 'medium') errs.push(`${at}: confidence must be high or medium`);
    if (typeof c.approved !== 'boolean') errs.push(`${at}: approved must be true or false`);
    if (c.all !== undefined && typeof c.all !== 'boolean') errs.push(`${at}: all must be true or false`);
  });
  return errs;
}

const occurrences = (text: string, part: string) => text.split(part).length - 1;

/**
 * Applies the corrections for one field, in file order. Each entry must match the text as it stands
 * after the earlier applied entries: exactly once, or at least once with `all`. An entry that is not
 * applied is still checked, so a stale correction is caught before review rather than after.
 */
export function applyCorrections(
  text: string,
  list: readonly Correction[],
  apply: (c: Correction) => boolean,
): { text: string; errors: string[] } {
  const errors: string[] = [];
  let out = text;
  for (const c of list) {
    const n = occurrences(out, c.old);
    const where = c.item !== undefined ? `item ${c.item} ${c.field}` : `chapter ${c.chapter} ${c.field}`;
    if (n === 0) {
      errors.push(`correction for ${where} no longer matches the source: ${c.old}`);
      continue;
    }
    if (n > 1 && !c.all) {
      errors.push(`correction for ${where} matches ${n} places; lengthen "old" or set "all": ${c.old}`);
      continue;
    }
    if (apply(c)) out = c.all ? out.split(c.old).join(c.new) : out.replace(c.old, () => c.new);
  }
  return { text: out, errors };
}

/**
 * The same corrections carried into a mapped item's text parts (quran-map.json stores raw slices of
 * the source). A correction applies to the parts that hold its old text; one that falls in no part
 * (it sits in the Quran wording the map replaces, or spans a cut) is an error, so it is not silently
 * lost.
 */
export function correctParts<P extends Record<ItemField, string | null>>(
  parts: readonly P[],
  list: readonly Correction[],
  apply: (c: Correction) => boolean,
): { parts: P[]; errors: string[] } {
  const errors: string[] = [];
  const out = parts.map((p) => ({ ...p }));
  for (const c of list) {
    if (!apply(c)) continue;
    const field = c.field as ItemField;
    let hit = false;
    for (const p of out) {
      const t = p[field];
      if (t === null || !t.includes(c.old)) continue;
      hit = true;
      (p as Record<ItemField, string | null>)[field] = c.all ? t.split(c.old).join(c.new) : t.replace(c.old, () => c.new);
    }
    if (!hit) errors.push(`correction for mapped item ${c.item} ${c.field} is in none of its text parts: ${c.old}`);
  }
  return { parts: out, errors };
}
