import type { RecitePassage } from '../useRecitePassage';
import type { ExpectedWord, Openers, SurahReference } from './types';

const FORMAT_VERSION = 1;

/** A passage ayah the reference does not match: missing, or with another number of words. */
export class ReferenceMismatch extends Error {
  readonly verseKey: string;

  constructor(verseKey: string, detail: string) {
    super(`Reference does not match ${verseKey}: ${detail}`);
    this.name = 'ReferenceMismatch';
    this.verseKey = verseKey;
  }
}

function parseVersioned(json: string): Record<string, unknown> {
  const data = JSON.parse(json) as Record<string, unknown> | null;
  if (!data || typeof data !== 'object' || data.v !== FORMAT_VERSION) {
    throw new Error(`Unsupported reference version: ${String((data as { v?: unknown } | null)?.v)}`);
  }
  return data;
}

/** A surah's reference file, already inflated. */
export function parseSurahReference(json: string): SurahReference {
  const data = parseVersioned(json);
  return { chapter: data.chapter as number, ayat: data.ayat as SurahReference['ayat'] };
}

/** The 000 reference file's isti'adha and basmalah sounds, already inflated. */
export function parseOpeners(json: string): Openers {
  const { openers } = parseVersioned(json) as { openers: Openers };
  return { istiadha: openers.istiadha, basmalah: openers.basmalah };
}

/** The expected sounds of every word of the passage, in order, one per passage word. */
export function expectedForPassage(
  passage: RecitePassage,
  refs: ReadonlyMap<number, SurahReference>,
): ExpectedWord[] {
  const ref = refs.get(passage.chapter);
  const out: ExpectedWord[] = [];
  passage.ayat.forEach((ayah, ayahIndex) => {
    if (!ref) throw new ReferenceMismatch(ayah.verseKey, `no reference for surah ${passage.chapter}`);
    const words = ref.ayat[ayah.number - 1];
    if (!words) throw new ReferenceMismatch(ayah.verseKey, 'no such ayah in the reference');
    if (words.length !== ayah.words.length) {
      throw new ReferenceMismatch(ayah.verseKey, `${ayah.words.length} words, reference has ${words.length}`);
    }
    ayah.words.forEach((word, i) => {
      const [mid, stop, start, joined] = words[i]!;
      out.push({
        key: word.key,
        mid,
        stop: stop ?? mid,
        start: start ?? mid,
        // Nothing precedes the passage's first ayah, so it cannot be run on from one.
        joined: i === 0 && ayahIndex > 0 ? joined : null,
      });
    });
  });
  return out;
}
