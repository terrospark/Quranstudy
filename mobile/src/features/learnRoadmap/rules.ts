/**
 * The 110 grammar rules of the general-Arabic roadmap, in roadmap order.
 *
 * Titles are English concept names only. Arabic terms are not included yet:
 * they must be written and checked by a person before release (plan Q3).
 * `proofed` stays false until that check is done.
 *
 * Numbering follows the roadmap. Rules 1 to 27 (the basic block) have no
 * single printed number across their three lists, so they are numbered here
 * in the order they appear: noun rules 1 to 14, verb rules 15 to 21,
 * general rules 22 to 27.
 */

export type RuleBlock = 'basic' | 'case' | 'sarf' | 'last';

export type RuleEntry = {
  id: string;
  number: number;
  block: RuleBlock;
  title: string;
  proofed: false;
};

const BASIC: readonly string[] = [
  // Noun sentences (the 14 noun rules)
  'Pointing nouns',
  'The gender of nouns',
  'Definite and indefinite',
  'Pronouns',
  'Attached pronouns',
  'The number of nouns',
  'Non-human plurals',
  'The dual',
  'The sound masculine plural',
  'The sound feminine plural',
  'The broken plural',
  "Mubtada' and khabar",
  'The forms of the khabar',
  'The description',
  // Verb sentences (7 verb rules)
  'Types of verb',
  'The past tense',
  'The present tense',
  'The command',
  'The future tense',
  "The fa'il",
  'Transitive and intransitive',
  // General rules (6)
  'Types of word',
  'Particles',
  'Questions',
  'Conjunctions',
  'Negation',
  'Calling someone',
];

const CASE: readonly string[] = [
  'Particles of jarr',
  'The idafa',
  'Numbers',
  'Adverbs of time and place',
  "The ma'tuf",
  'The object',
  'Verb and doer agreement',
  'Absolute negation',
  "Mu'rab and mabni",
  'The three cases',
  'The original signs',
  'Word and speech',
  'The substitute signs',
  'The badal',
  'Signs of the noun',
  'Signs of the verb and the particle',
  'Word order',
  'Relative pronouns',
  'The completing clause',
  'Particles of nasb',
  'Kana and her sisters',
  'The muta‘allaq',
  'Istinaf',
  'Mamnu‘ min as-sarf',
  'The verb of wonder',
  'The passive voice',
  'The deputy doer',
  'Feminine markers',
  'The emphasis follower',
  'The exception',
  'Particles of jazm',
  'The fourth state',
  'The five verbs',
  'The conditional sentence',
  'Inna and her sisters',
  'Words of emphasis',
  'Nouns ending in a long vowel',
  'The tamyiz',
  'The hal',
  'Attached pronoun positions',
  'The kinds of definite noun',
  'Mabni verbs',
  'Fixed verbs',
];

const SARF: readonly string[] = [
  'The nisba',
  'The comparative',
  'The masdar',
  'The root system',
  'The sarf scale',
  'Patterns of the plain verb',
  'Hamzat al-wasl and hamzat al-qat‘',
  'The noun of instrument',
  'Nouns of time and place',
  'The active participle',
  'The passive participle',
  'Jamid and mushtaqq',
  'The quality adjective',
  'Forms of intensity',
  'The noun of once and of manner',
  'The absolute object',
  'The derived verb forms',
  'Ibdal',
  'Four-letter verbs',
  'Sound roots',
  'Hamzated verbs',
  'Idgham',
  'The hollow verb',
  'The defective verb',
  'The mithal and the lafif',
  'The sarf saghir',
  'The defective noun',
];

const LAST: readonly string[] = [
  "The 'amil",
  'Sentences in i‘rab',
  'The object of purpose',
  'The object of accompaniment',
  'The masdar mu’awwal',
  'Conditional particles',
  'The kinds of munada',
  // 105: the OCR of this title is unreliable. The English is a guess that
  // must be checked against the PDF before release (see plan Q4).
  "I‘mal and ilgha' (title to be proofed)",
  'The nun of emphasis',
  'Zanna and her sisters',
  'Kada and her sisters',
  'The diminutive',
  'The verb-noun',
];

const BLOCKS: readonly [RuleBlock, readonly string[]][] = [
  ['basic', BASIC],
  ['case', CASE],
  ['sarf', SARF],
  ['last', LAST],
];

function build(): RuleEntry[] {
  const out: RuleEntry[] = [];
  let n = 0;
  for (const [block, titles] of BLOCKS) {
    for (const title of titles) {
      n += 1;
      out.push({
        id: `r${String(n).padStart(3, '0')}`,
        number: n,
        block,
        title,
        proofed: false,
      });
    }
  }
  return out;
}

export const RULES: readonly RuleEntry[] = build();

export const RULE_COUNTS: Record<RuleBlock, number> = {
  basic: BASIC.length,
  case: CASE.length,
  sarf: SARF.length,
  last: LAST.length,
};
