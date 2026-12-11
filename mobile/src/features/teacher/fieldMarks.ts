import { copy } from '../../copy';
import type { GrammarCatalog, GrammarItem } from '../../api/grammar';

/**
 * A Field Mark (ADR 0011): the one thing of grammar to notice in an ayah of Al-Fātiḥah, felt in
 * plain words first, named after, and then spotted on the Mushaf with curated grammar items.
 * Only ayat whose items are curated and drawn on the Mushaf have one; the rest have none, because
 * a grammar claim nobody has reviewed is not taught.
 */
export interface FieldMark {
  verseKey: string;
  title: string;
  note: string;
  term: string;
  /** Curated grammar bank items, asked in this order on this ayah. */
  itemIds: readonly string[];
}

const MARKS: readonly FieldMark[] = [
  {
    verseKey: '1:2',
    get title() { return copy.fieldMarkNominalTitle; },
    get note() { return copy.fieldMarkNominalNote; },
    get term() { return copy.fieldMarkNominalTerm; },
    itemIds: ['nominal-sentence.06', 'cases.10'],
  },
  {
    verseKey: '1:5',
    get title() { return copy.fieldMarkWeTitle; },
    get note() { return copy.fieldMarkWeNote; },
    get term() { return copy.fieldMarkWeTerm; },
    itemIds: ['word-types.13', 'verb-tenses.11'],
  },
  {
    verseKey: '1:6',
    get title() { return copy.fieldMarkFollowTitle; },
    get note() { return copy.fieldMarkFollowNote; },
    get term() { return copy.fieldMarkFollowTerm; },
    itemIds: ['naat.11', 'cases.02'],
  },
];

export function fieldMarkFor(verseKey: string | null): FieldMark | null {
  return MARKS.find((m) => m.verseKey === verseKey) ?? null;
}

export const fieldMarks = (): readonly FieldMark[] => MARKS;

/**
 * The mark's items as the catalog serves them, in order. An item the catalog no longer serves,
 * or one about another ayah, is left out; a mark with none left is not shown at all.
 */
export function fieldMarkItems(mark: FieldMark, catalog: GrammarCatalog | undefined): GrammarItem[] {
  if (!catalog) return [];
  const [chapter, verse] = mark.verseKey.split(':').map(Number);
  return mark.itemIds.flatMap((id) => {
    const item = catalog.byId.get(id);
    if (!item || item.source.kind !== 'quran' || item.source.chapter !== chapter || item.source.verse !== verse) return [];
    return item.type === 'tap_mushaf' || (item.type === 'multiple_choice' && item.mushaf) ? [item] : [];
  });
}
