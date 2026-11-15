/** Parsing for the Quranic Arabic Corpus morphology file (corpus.quran.com, GNU GPL, © Kais Dukes). */

export type CorpusWord = {
  /** 'chapter:verse:position', the same shape Quran Foundation uses for word locations. */
  location: string;
  chapter: number;
  verse: number;
  position: number;
  /** Root in Buckwalter transliteration, e.g. 'Hmd'; null for particles and similar. */
  rootBw: string | null;
  lemma: string | null;
  /** Corpus tag of the stem segment, e.g. 'N', 'V', 'PN'. */
  pos: string;
  /** Plain-English form, e.g. 'noun', 'verb (form II)', 'active participle'. */
  formLabel: string;
  /** All corpus segments in this word, including the stem's complete feature tags. */
  segments: CorpusSegment[];
};

export type CorpusSegment = {
  form: string;
  tag: string;
  features: string[];
};

const BW: Record<string, string> = {
  "'": 'ء',
  '>': 'أ',
  '<': 'إ',
  '&': 'ؤ',
  '}': 'ئ',
  '|': 'آ',
  '{': 'ٱ',
  '`': 'ٰ',
  A: 'ا',
  b: 'ب',
  p: 'ة',
  t: 'ت',
  v: 'ث',
  j: 'ج',
  H: 'ح',
  x: 'خ',
  d: 'د',
  '*': 'ذ',
  r: 'ر',
  z: 'ز',
  s: 'س',
  $: 'ش',
  S: 'ص',
  D: 'ض',
  T: 'ط',
  Z: 'ظ',
  E: 'ع',
  g: 'غ',
  f: 'ف',
  q: 'ق',
  k: 'ك',
  l: 'ل',
  m: 'م',
  n: 'ن',
  h: 'ه',
  w: 'و',
  Y: 'ى',
  y: 'ي',
  // Short vowels, shadda, sukun and tanwin
  a: '\u064E',
  u: '\u064F',
  i: '\u0650',
  o: '\u0652',
  '~': '\u0651',
  F: '\u064B',
  N: '\u064C',
  K: '\u064D',
  '^': '\u0653',
  '#': '\u0654',
  _: '\u0640',
};

/** Buckwalter transliteration to Arabic letters. Unknown characters are kept as they are. */
export function bwToArabic(bw: string): string {
  return Array.from(bw, (c) => BW[c] ?? c).join('');
}

const LOCATION = /^\((\d+):(\d+):(\d+):(\d+)\)$/;
const VERB_FORMS = /^\((II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)\)$/;

function formLabelFor(pos: string, features: string[]): string {
  // The corpus writes participles as two features (ACT|PCPL, PASS|PCPL); ACT_PCPL is accepted too.
  const participle = features.includes('PCPL');
  if (features.includes('ACT_PCPL') || (participle && features.includes('ACT')))
    return 'active participle';
  if (features.includes('PASS_PCPL') || (participle && features.includes('PASS')))
    return 'passive participle';
  if (features.includes('VN')) return 'verbal noun';
  switch (pos) {
    case 'N':
      return 'noun';
    case 'ADJ':
      return 'adjective';
    case 'PN':
      return 'proper noun';
    case 'V': {
      const form = features.map((f) => VERB_FORMS.exec(f)?.[1]).find(Boolean);
      return form ? `verb (form ${form})` : 'verb';
    }
    default:
      return 'word';
  }
}

/**
 * One entry per word, in Quran order. A word is a run of segments sharing chapter:verse:word;
 * the root, lemma and part of speech come from the segment that carries a ROOT (or, for words
 * without a root, from the stem segment if there is one).
 */
export function parseCorpus(text: string): CorpusWord[] {
  const words = new Map<string, CorpusWord>();
  for (const line of text.split(/\r?\n/)) {
    if (line === '' || line.startsWith('#') || line.startsWith('LOCATION')) continue;
    const [loc, form = '', tag = '', featureText = ''] = line.split('\t');
    const m = LOCATION.exec(loc ?? '');
    if (!m) continue;
    const [chapter, verse, position] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const location = `${chapter}:${verse}:${position}`;
    const features = featureText.split('|');
    const segment = { form, tag, features };
    const root = features.find((f) => f.startsWith('ROOT:'))?.slice(5) ?? null;
    // A trailing number marks a homonym (maE2); it is not part of the word.
    const lemma =
      features
        .find((f) => f.startsWith('LEM:'))
        ?.slice(4)
        .replace(/\d+$/, '') ?? null;
    const isStem = features.includes('STEM');

    const existing = words.get(location);
    if (!existing) {
      words.set(location, {
        location,
        chapter,
        verse,
        position,
        rootBw: root,
        lemma,
        pos: isStem ? posOf(features, tag) : tag,
        formLabel: isStem ? formLabelFor(posOf(features, tag), features) : 'word',
        segments: [segment],
      });
    } else {
      existing.segments.push(segment);
      if (isStem && (root !== null || existing.formLabel === 'word')) {
        existing.rootBw = root ?? existing.rootBw;
        existing.lemma = lemma ?? existing.lemma;
        existing.pos = posOf(features, tag);
        existing.formLabel = formLabelFor(existing.pos, features);
      }
    }
  }
  return [...words.values()];
}

function posOf(features: string[], tag: string): string {
  return features.find((f) => f.startsWith('POS:'))?.slice(4) ?? tag;
}
