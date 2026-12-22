import type { CorpusSegment } from './corpus.js';

export type WordAspect = 'perfect' | 'imperfect' | 'imperative';
export type WordGrammar = {
  pos: string;
  verbForm: string | null;
  aspect: WordAspect | null;
  person: string | null;
  gender: 'masculine' | 'feminine' | null;
  number: 'singular' | 'dual' | 'plural' | null;
  mood: string | null;
  voice: 'active' | 'passive' | null;
  case: 'nominative' | 'accusative' | 'genitive' | null;
  state: 'definite' | 'indefinite' | 'construct' | null;
  participle: 'active' | 'passive' | null;
  verbalNoun: boolean;
  prefixes: string[];
  suffixes: string[];
  line: string;
};

const POS_NAMES: Record<string, string> = {
  ACC: 'accusative particle',
  V: 'verb',
  N: 'noun',
  PN: 'proper noun',
  ADJ: 'adjective',
  P: 'preposition',
  CONJ: 'conjunction',
  PRON: 'pronoun',
  PRO: 'prohibition particle',
  REL: 'relative pronoun',
  DEM: 'demonstrative',
  PREP: 'preposition',
  NEG: 'negative particle',
  INTG: 'interrogative',
  LOC: 'locative',
  T: 'time adverb',
  AMD: 'amendment particle',
  ANS: 'answer particle',
  AVR: 'aversion particle',
  CERT: 'certainty particle',
  COND: 'conditional particle',
  EXH: 'exhortation particle',
  EXL: 'explanation particle',
  EXP: 'exceptive particle',
  FUT: 'future particle',
  IMPN: 'imperative verbal noun',
  INC: 'inceptive particle',
  INL: 'Quranic initials',
  INT: 'interpretation particle',
  PREV: 'preventive particle',
  RES: 'restriction particle',
  RET: 'retraction particle',
  SUB: 'subordinating conjunction',
  SUP: 'supplementary particle',
  SUR: 'surprise particle',
};
const ASPECTS: Record<string, WordAspect> = {
  PERF: 'perfect',
  IMPF: 'imperfect',
  IMPV: 'imperative',
};
const MOODS: Record<string, string> = {
  IND: 'indicative',
  SUBJ: 'subjunctive',
  JUS: 'jussive',
  ENER: 'energetic',
};
const CASES = { NOM: 'nominative', ACC: 'accusative', GEN: 'genitive' } as const;
const STATES = { DEF: 'definite', INDEF: 'indefinite', CON: 'construct' } as const;
const PREFIX_NAMES: Record<string, string> = {
  'wa+': 'wa- (and)',
  'w:CONJ+': 'wa- (and)',
  'w:REM+': 'wa- (resumption)',
  'w:CIRC+': 'wa- (circumstantial)',
  'w:SUP+': 'wa- (supplementary)',
  'w:COM+': 'wa- (accompaniment)',
  'w:P+': 'wa- (oath)',
  'fa+': 'fa- (so/then)',
  'f:CONJ+': 'fa- (then)',
  'f:REM+': 'fa- (resumption)',
  'f:RSLT+': 'fa- (result)',
  'f:CAUS+': 'fa- (causative)',
  'f:SUP+': 'fa- (supplementary)',
  'bi+': 'bi- (with)',
  'li+': 'li- (for/to)',
  'l:P+': 'li- (for/to)',
  'l:PRP+': 'li- (for)',
  'l:EMPH+': 'la- (emphasis)',
  'l:IMPV+': 'li- (imperative)',
  'ka+': 'ka- (like)',
  'Al+': 'al- (the)',
  'sa+': 'sa- (will)',
  'ya+': 'yā- (vocative)',
  'ha+': 'hā- (vocative)',
  'ta+': 'tā- (oath)',
  'A:EQ+': 'a- (equative)',
  'A:INTG+': 'a- (question)',
};
const SUFFIX_NAMES: Record<string, string> = {
  '+hu': '-hu (him)',
  '+hi': '-hi (him)',
  '+hum': '-hum (them)',
  '+hun~a': '-hunna (them, feminine)',
  '+ka': '-ka (you)',
  '+ki': '-ki (you, feminine)',
  '+kum': '-kum (you, plural)',
  '+naA': '-nā (us)',
  '+iy': '-ī (my)',
  '+nA': '-nā (we)',
  '+n:EMPH': '-n (emphasis)',
  '+VOC': 'vocative particle',
};
const PRONOUN_SUFFIX_NAMES: Record<string, string> = {
  'PRON:1P': '-nā (us)',
  'PRON:1S': '-ī (me)',
  'PRON:2D': '-kumā (you two)',
  'PRON:2FD': '-kumā (you two, feminine)',
  'PRON:2FP': '-kunna (you, feminine plural)',
  'PRON:2FS': '-ki (you, feminine)',
  'PRON:2MD': '-kumā (you two)',
  'PRON:2MP': '-kum (you plural)',
  'PRON:2MS': '-ka (you)',
  'PRON:3D': '-humā (them two)',
  'PRON:3FD': '-humā (them two, feminine)',
  'PRON:3FP': '-hunna (them, feminine plural)',
  'PRON:3FS': '-hā (her)',
  'PRON:3MD': '-humā (them two)',
  'PRON:3MP': '-hum (them)',
  'PRON:3MS': '-hu (him)',
};

function featureValue(features: string[], key: string): string | null {
  return features.find((f) => f.startsWith(`${key}:`))?.slice(key.length + 1) ?? null;
}

function formLabel(features: string[]): string | null {
  return (
    features
      .map((f) => /^\((I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)\)$/.exec(f)?.[1])
      .find(Boolean) ?? null
  );
}

function personFeatures(features: string[]) {
  const code = features.find((f) => /^[123](?:MS|MD|MP|FS|FD|FP|M|F|S|D|P)$/.test(f));
  if (!code) return { person: null, gender: null, number: null };
  const match = /^([123])(MS|MD|MP|FS|FD|FP|M|F|S|D|P)$/.exec(code)!;
  const personNames = { '1': '1st person', '2': '2nd person', '3': '3rd person' };
  const tail = match[2]!;
  const genderCode = /^(M|F)/.exec(tail)?.[1];
  const numberCode = /(S|D|P)$/.exec(tail)?.[1];
  return {
    person: personNames[match[1] as '1' | '2' | '3'],
    gender:
      genderCode === 'M'
        ? ('masculine' as const)
        : genderCode === 'F'
          ? ('feminine' as const)
          : null,
    number:
      numberCode === 'S'
        ? ('singular' as const)
        : numberCode === 'D'
          ? ('dual' as const)
          : numberCode === 'P'
            ? ('plural' as const)
            : null,
  };
}

function nominalFeatures(features: string[]): {
  gender: 'masculine' | 'feminine' | null;
  number: 'singular' | 'dual' | 'plural' | null;
} {
  const code = features.find((f) => /^(MS|MD|MP|FS|FD|FP)$/.test(f));
  const genderCode = code?.[0] ?? features.find((f) => f === 'M' || f === 'F');
  const numberCode = code?.[1] ?? features.find((f) => f === 'S' || f === 'D' || f === 'P');
  const codeGender = genderCode === 'M' ? 'masculine' : genderCode === 'F' ? 'feminine' : null;
  return {
    gender: codeGender,
    number:
      numberCode === 'S'
        ? ('singular' as const)
        : numberCode === 'D'
          ? ('dual' as const)
          : numberCode === 'P'
            ? ('plural' as const)
            : null,
  };
}

const SUBJECT_NAMES: Record<string, string> = {
  '1S': 'I',
  '1P': 'we',
  '2MS': 'you',
  '2FS': 'you, feminine',
  '2D': 'you two',
  '2MD': 'you two',
  '2FD': 'you two',
  '2MP': 'you, plural',
  '2FP': 'you, feminine plural',
  '3MS': 'he',
  '3FS': 'she',
  '3D': 'they two',
  '3MD': 'they two',
  '3FD': 'they two',
  '3MP': 'they',
  '3FP': 'they, feminine',
};

/*
 * MAQAM (roots/maqam.ts) names attached parts with its own codes. Rows already imported hold the
 * codes it had no name for as they are ('3mp_pron', '>a_ques'), so they are read here.
 */
const MAQAM_QUESTION = '>a_ques+';
const MAQAM_NAMES: Record<string, string> = {
  '>a_ques+': 'a- (question)',
  'la_rc+': 'la- (result)',
  'li_sub+': 'li- (so that)',
  'PRON:MA_REL': '-mā (what)',
  'PRON:MA_INTERROG': '-ma (question)',
  'PRON:MAN_REL': '-man (whom)',
  'PRON:LA_NEG': '-lā (not)',
  // Not a code of its own: mA_rel on a particle such as innamā, where it does not mean "what".
  MA_ATTACHED: '-mā (attached)',
};
/** MAQAM's named endings are stored with a leading tatweel; older corpus forms are Buckwalter. */
const TATWEEL = '\u0640';
const LETTER_MARKS = /[\u064b-\u065f\u0670\u06d6-\u06ed]/g;
/** A word opening with hamza and fatha, then a vowelled letter or a long alif. */
const OPENS_WITH_QUESTION = /^\u0623\u064e(?:\u0622|[\u0621-\u064a][\u064e-\u0650])/;
const ENDS_IN_HI = /\u0647\u0650[\u06d6-\u06ed\s]*$/;

const stemOf = (segments: CorpusSegment[]) =>
  segments.find((s) => s.features.includes('STEM')) ?? segments[0];

/** The dataset also puts its question code on words that ask nothing (2:26:13, 105:3:4). */
function asksQuestion(stem: CorpusSegment | undefined): boolean {
  const word = (stem?.form ?? '').replace(/^[\u06d6-\u06ed\s]+/, '');
  if (!OPENS_WITH_QUESTION.test(word)) return false;
  // The hamza belongs to the word itself when its dictionary form opens the same way.
  const lemma = (featureValue(stem?.features ?? [], 'LEM') ?? '').replace(LETTER_MARKS, '');
  return !/^\u0623../.test(lemma) || !word.replace(LETTER_MARKS, '').startsWith(lemma);
}

/** The name of an attached part stored under a MAQAM code, or null when it is not one. */
function maqamName(segment: CorpusSegment, stem: CorpusSegment | undefined): string | null {
  const pos = featureValue(stem?.features ?? [], 'POS');
  for (const feature of segment.features) {
    const pronoun = /^PRON:([123][MFSDP]{1,2})_(?:PRON|POSS|DOBJ)$/.exec(feature);
    if (pronoun) return PRONOUN_SUFFIX_NAMES[`PRON:${pronoun[1]}`] ?? null;
    if (feature === 'wa_prep+') {
      const lemma = (featureValue(stem?.features ?? [], 'LEM') ?? '').replace(LETTER_MARKS, '');
      // An oath by the Lord; elsewhere (5:36:11) it only joins.
      return lemma === '\u0631\u0628' ? 'wa- (oath)' : 'wa- (and)';
    }
    if (feature === 'PRON:MA_REL' && pos !== 'PREP' && pos !== 'P') return MAQAM_NAMES.MA_ATTACHED!;
    if (MAQAM_NAMES[feature]) return MAQAM_NAMES[feature]!;
  }
  return null;
}

/**
 * On a verb the corpus tags the subject ending with the same PRON code as an object pronoun
 * (yu'min-una "they believe" is STEM 3MP + SUFFIX PRON:3MP). The first pronoun suffix whose
 * code matches the verb's own person code is the subject marker, not an object. MAQAM lists
 * attached objects only, so its endings are never the subject (2:97:7).
 */
function listedSegments(
  segments: CorpusSegment[],
  kind: 'PREFIX' | 'SUFFIX',
  verbPersonCode: string | null = null,
): string[] {
  let subjectSeen = false;
  const stem = stemOf(segments);
  // The disconnected letters (2:1:1) have no attached parts, whatever the dataset says.
  if (stem?.features.includes('POS:INL')) return [];
  // Where the question code is wrong, the prefixes beside it are wrong too (2:186:9, 63:8:9).
  if (
    kind === 'PREFIX' &&
    segments.some((s) => s.features.includes(MAQAM_QUESTION)) &&
    !asksQuestion(stem)
  )
    return [];
  return segments
    .filter((s) => s.features.includes(kind))
    .map((s) => {
      if (kind === 'SUFFIX' && verbPersonCode && !subjectSeen && !s.form.startsWith(TATWEEL)) {
        const pronoun = s.features.find((f) => f.startsWith('PRON:'));
        if (pronoun && pronoun.slice(5) === verbPersonCode) {
          subjectSeen = true;
          const who = SUBJECT_NAMES[verbPersonCode];
          return who ? `subject ending (${who})` : 'subject ending';
        }
      }
      const named = maqamName(s, stem);
      if (named === PRONOUN_SUFFIX_NAMES['PRON:3MS'] && ENDS_IN_HI.test(stem?.form ?? ''))
        return '-hi (him)';
      if (named) return named;
      const names = kind === 'PREFIX' ? PREFIX_NAMES : SUFFIX_NAMES;
      const taggedForm = s.features.find((feature) => names[feature] !== undefined);
      if (kind === 'SUFFIX') {
        const pronoun = s.features.find((feature) => PRONOUN_SUFFIX_NAMES[feature] !== undefined);
        if (pronoun) {
          if (pronoun === 'PRON:3MS' && s.form === 'hi') return '-hi (him)';
          return PRONOUN_SUFFIX_NAMES[pronoun]!;
        }
      }
      const lookupForm =
        taggedForm ?? (kind === 'SUFFIX' && !s.form.startsWith('+') ? `+${s.form}` : s.form);
      if (names[lookupForm]) return names[lookupForm]!;
      const raw = s.form.replace(/^\+|\+$/g, '');
      return kind === 'PREFIX' ? `${raw}-` : `-${raw}`;
    });
}

/**
 * Interprets the Quranic Arabic Corpus feature vocabulary for one word. The stem supplies the
 * grammar; non-stem segments are retained as short attached-prefix/suffix notes.
 */
export function parseWordGrammar(segments: CorpusSegment[]): WordGrammar {
  const stem = stemOf(segments);
  const features = stem?.features ?? [];
  const rawPos = featureValue(features, 'POS') ?? stem?.tag ?? '';
  const pos = POS_NAMES[rawPos] ?? (rawPos ? rawPos.toLowerCase() : 'word');
  const isVerb = rawPos === 'V';
  const aspect = features.map((f) => ASPECTS[f]).find(Boolean) ?? null;
  const form = formLabel(features);
  const personFeatures_: {
    person: string | null;
    gender: 'masculine' | 'feminine' | null;
    number: 'singular' | 'dual' | 'plural' | null;
  } = isVerb ? personFeatures(features) : { person: null, ...nominalFeatures(features) };
  const moodCode = featureValue(features, 'MOOD') ?? features.find((f) => MOODS[f]) ?? null;
  const mood = moodCode ? (MOODS[moodCode] ?? moodCode.toLowerCase()) : null;
  const voice = features.includes('PASS') ? 'passive' : features.includes('ACT') ? 'active' : null;
  const grammaticalCase = features.map((f) => CASES[f as keyof typeof CASES]).find(Boolean) ?? null;
  const state =
    features.map((f) => STATES[f as keyof typeof STATES]).find(Boolean) ??
    (segments.some((s) => s.features.includes('PREFIX') && s.features.includes('Al+'))
      ? ('definite' as const)
      : null);
  const participle = features.includes('PCPL')
    ? features.includes('PASS')
      ? 'passive'
      : 'active'
    : features.includes('PASS_PCPL')
      ? 'passive'
      : features.includes('ACT_PCPL')
        ? 'active'
        : null;
  const verbalNoun = features.includes('VN');
  const prefixes = listedSegments(segments, 'PREFIX');
  const verbPersonCode = isVerb
    ? (features.find((f) => /^[123](?:MS|MD|MP|FS|FD|FP|M|F|S|D|P)$/.test(f)) ?? null)
    : null;
  const suffixes = listedSegments(segments, 'SUFFIX', verbPersonCode);
  const parts = [pos[0]?.toUpperCase() + pos.slice(1)];
  if (isVerb && form) parts.push(`Form ${form}`);
  if (aspect) parts.push(aspect);
  if (personFeatures_.person) {
    parts.push(
      [personFeatures_.person, personFeatures_.gender, personFeatures_.number]
        .filter(Boolean)
        .join(' '),
    );
  } else {
    if (participle) parts.push(`${participle} participle`);
    else if (verbalNoun) parts.push('verbal noun');
    const agreement = [personFeatures_.gender, personFeatures_.number].filter(Boolean).join(' ');
    if (agreement) parts.push(agreement);
  }
  if (mood) parts.push(mood);
  if (voice && isVerb) parts.push(voice);
  if (grammaticalCase) parts.push(grammaticalCase);
  if (state) parts.push(state);
  if (prefixes.length) parts.push(`with prefix ${prefixes.join(', ')}`);
  if (suffixes.length) parts.push(`with suffix ${suffixes.join(', ')}`);

  return {
    pos,
    verbForm: form,
    aspect,
    ...personFeatures_,
    mood,
    voice,
    case: grammaticalCase,
    state,
    participle,
    verbalNoun,
    prefixes,
    suffixes,
    line: parts.join(' · '),
  };
}
