/**
 * Strict Arabic-linguistics grounding, intent classification, deterministic refusal,
 * and cache-key derivation for the adult-only 18+ AI "Ustadh" (/v1/tutor/*, ADR 0008).
 */
import { createHash } from 'node:crypto';

export type TutorLang = 'en' | 'ar' | 'ha';
export type TutorIntent = 'morphology' | 'syntax_irab' | 'balaghah' | 'out_of_scope_fiqh_tafsir';

export interface TutorCitation {
  source: 'MAQAM' | 'Jariya Scholar Fragment' | 'Jariya Balaghah Note';
  ref: string;
  fact: string;
}

export interface GroundedWordFact {
  location: string;
  lemma: string | null;
  root: string | null;
  wazn: string | null;
  verbForm: string | null;
  pos: string;
  formLabel: string;
  gloss: string | null;
  clitics: unknown;
  maqamFeatures: unknown;
}

export interface GroundedFragmentFact {
  id: string;
  fragmentType: string;
  startPos: number;
  endPos: number;
  governorPos: number | null;
  governedPos: number | null;
  consensusStatus: string;
  ikhtilafNote: unknown;
  reviewerId: string | null;
}

const OUT_OF_SCOPE_PATTERNS = [
  /\b(halal|haram|haraam|permissible|forbidden|fatwa|fiqh|ruling|sinful|makruh|wajib|sunnah|bidah|aqeedah|aqidah|theology|sect|shia|sunni|tafsir|exegesis|interpret|historical|abrogat|naskh)\b/i,
  /(حلال|حرام|فتوى|فقه|حكم شرعي|تفسير|عقيدة|يجوز|لا يجوز)/,
  /\b(halal|haram|fatawa|fikihu|hukunci|tafsiri|akida|ya halatta)\b/i,
];

const BALAGHAH_PATTERNS = [
  /\b(balaghah|rhetoric|fronting|taqdim|emphasis|nominal vs verbal|why .* instead of|style|eloquence)\b/i,
  /(بلاغة|تقديم|تأخير|حصر|جملة اسمية|فعلية)/,
];

const SYNTAX_PATTERNS = [
  /\b(i'rab|irab|case|mansub|marfu|majrur|majzum|nominative|accusative|genitive|jussive|fathah|dammah|kasrah|ending|idafah|mudaf|sifah|na't|jar|majrur|subject|object|fail|maful|amil|governor|clause|sentence|why does .* end)\b/i,
  /(إعراب|منصوب|مرفوع|مجرور|مجزوم|فتحة|ضمة|كسرة|فاعل|مفعول|مضاف|صفة|نعت|عامل|جار)/,
  /\b(nahawu|wasali|fataha|damma|kasara|mai aiki)\b/i,
];

/**
 * Classifies a Learner's question before any LLM call is made.
 * Fiqh, fatwa, and tafsir questions are declined deterministically with zero LLM spend.
 */
export function classifyTutorIntent(question: string): TutorIntent {
  const q = question.trim();
  if (OUT_OF_SCOPE_PATTERNS.some((re) => re.test(q))) return 'out_of_scope_fiqh_tafsir';
  if (BALAGHAH_PATTERNS.some((re) => re.test(q))) return 'balaghah';
  if (SYNTAX_PATTERNS.some((re) => re.test(q))) return 'syntax_irab';
  return 'morphology';
}

export function buildTutorCacheKey(opts: {
  verseKey: string;
  wordPos: number | null;
  intent: TutorIntent;
  lang: TutorLang;
  question: string;
  schemaVersion?: number;
}): string {
  // The answer is shared, so it may only be given to someone who asked the same thing: otherwise one
  // person's wording could decide what everybody else is told.
  const question = opts.question.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
  const raw = `${opts.verseKey}|${opts.wordPos ?? 'ayah'}|${opts.intent}|${opts.lang}|v${opts.schemaVersion ?? 1}|${question}`;
  return createHash('sha256').update(raw).digest('hex');
}

export function buildRefusalPayload(
  reason: 'out_of_scope_fiqh_tafsir' | 'unverified_irab',
  verseKey: string,
  lang: TutorLang,
) {
  const tafsirLink = `/read?verse=${encodeURIComponent(verseKey)}&sheet=tafsir`;
  if (reason === 'out_of_scope_fiqh_tafsir') {
    const messages: Record<TutorLang, string> = {
      en: `Jariya's Ustādh answers Classical Arabic grammar and morphology questions only—not fiqh rulings or tafsīr. Please open the verified Quran Foundation tafsīr for ${verseKey}.`,
      ar: `يجيب أستاذ جارية عن أسئلة النحو والصرف العربي فقط، ولا يقدّم فتاوى فقهية أو تفسيراً. يرجى فتح التفسير المعتمد للآية ${verseKey}.`,
      ha: `Ustādh na Jariya yana amsa tambayoyin nahawu da sarf na Larabci ne kawai—ba fatawar fikihu ko tafsiri ba. Da fatan a buɗe ingantaccen tafsirin aya ${verseKey}.`,
    };
    return {
      refused: true,
      reason,
      answer: messages[lang],
      tafsirLink,
      citations: [] as TutorCitation[],
      aiLabel: false,
      canReport: false,
      cached: false,
    };
  }

  const unverifiedMessages: Record<TutorLang, string> = {
    en: `Detailed iʿrāb (syntax) for ${verseKey} has not been scholar-verified in Jariya yet, so the Ustādh will not guess. You can still ask about word roots and morphology, or open the verified tafsīr.`,
    ar: `لم يُراجَع الإعراب التفصيلي للآية ${verseKey} من قِبل المختصين في جارية بعد، ولذلك لا يخمن الأستاذ. يمكنك السؤال عن الجذور والصرف أو فتح التفسير المعتمد.`,
    ha: `Ba a riga an tantance cikakken nahawun (iʿrāb) aya ${verseKey} ba tukuna, don haka Ustādh ba zai yi hasashe ba. Kana iya tambaya kan tushen kalma ko ka buɗe ingantaccen tafsiri.`,
  };
  return {
    refused: true,
    reason,
    answer: unverifiedMessages[lang],
    tafsirLink,
    citations: [] as TutorCitation[],
    aiLabel: false,
    canReport: false,
    cached: false,
  };
}

export function buildCitationsFromFacts(
  word: GroundedWordFact | null,
  fragments: readonly GroundedFragmentFact[],
): TutorCitation[] {
  const out: TutorCitation[] = [];
  if (word) {
    out.push({
      source: 'MAQAM',
      ref: word.location,
      fact: `pos=${word.pos}${word.lemma ? `, lemma=${word.lemma}` : ''}${word.root ? `, root=${word.root}` : ''}${word.wazn ? `, wazn=${word.wazn}` : ''}`,
    });
  }
  for (const f of fragments) {
    out.push({
      source: 'Jariya Scholar Fragment',
      ref: `${f.id} (${f.consensusStatus}${f.reviewerId ? `, reviewed by ${f.reviewerId}` : ''})`,
      fact: `${f.fragmentType} words ${f.startPos}–${f.endPos}${f.governorPos ? ` (governor ${f.governorPos} → ${f.governedPos})` : ''}`,
    });
  }
  return out;
}

export function buildGroundedPrompt(opts: {
  verseKey: string;
  question: string;
  lang: TutorLang;
  word: GroundedWordFact | null;
  fragments: readonly GroundedFragmentFact[];
}): { system: string; user: string } {
  const langName = opts.lang === 'ar' ? 'Arabic' : opts.lang === 'ha' ? 'Hausa' : 'English';
  const system = [
    'You are a concise, respectful Classical Arabic language teacher inside Jariya.',
    `Reply strictly in ${langName}.`,
    'STRICT GROUNDING RULES:',
    '1. Base every grammatical and morphological statement ONLY on the verified JSON facts provided.',
    '2. NEVER invent, alter, strip diacritics from, or paraphrase Quranic verses.',
    '3. NEVER answer fiqh rulings, fatwas, or theological tafsir.',
    '4. If a fact is not in the JSON, explicitly state it is not in the verified record.',
    '5. Keep the explanation clear, warm, and under 120 words.',
  ].join('\n');

  const user = JSON.stringify({
    verseKey: opts.verseKey,
    question: opts.question,
    verifiedWord: opts.word,
    verifiedFragments: opts.fragments,
  });

  return { system, user };
}
