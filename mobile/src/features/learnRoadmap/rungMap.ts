/**
 * Which roadmap rules each chapter (rung of `grammar/route.ts`) teaches. Matched by hand from the
 * rung's point and the rule's title; this is a judgement, and a teacher should check it.
 *
 * Values are rule titles (as in `rules.ts`), not numbers: the basic block's numbers are ours.
 * A rung with no clear match is listed in NO_MATCH instead of being guessed at. Script rungs
 * (g-01 to g-10) and look-back rungs are NO_MATCH.
 */
import { RULES } from './rules';

export const RUNG_RULES: Readonly<Record<string, readonly string[]>> = {
  'b1-01': ['Pointing nouns'],
  'b1-02': ['Pointing nouns', 'Questions'],
  'b1-03': ['Definite and indefinite'],
  'b1-04a': ['Pronouns'],
  'b1-04b': ['Pronouns', 'Particles of jarr'],
  'b1-05': ['The idafa', 'Calling someone'],
  'b1-06': ['The gender of nouns'],
  'b1-07': ['Pointing nouns'],
  'b1-08': ['Particles of jarr'],
  'b1-09': ['The description'],
  'b1-11': ['Attached pronouns'],
  'b1-12': ['Pronouns', 'Questions'],
  'b1-13': ['Pointing nouns', 'The sound masculine plural'],
  'b1-14': ['Pronouns', 'Attached pronouns'],
  'b1-15': ['Adverbs of time and place'],
  'b1-16': ['The sound feminine plural'],
  'b1-17': ['The broken plural'],
  'b1-18': ['The dual'],
  'b1-19': ['Numbers'],
  'b1-20': ['Numbers'],
  'b1-22': ['Mamnu‘ min as-sarf'],
  'b1-23': ['Mamnu‘ min as-sarf'],
  'b2-01': ['Inna and her sisters'],
  'b2-02': ['Kana and her sisters'],
  'b2-03': ['The comparative', 'Numbers'],
  'b2-04': ['The past tense'],
  'b2-05': ['The fa\'il', 'The object'],
  'b2-06': ['The object of purpose'],
  'b2-07': ['The past tense', 'Kana and her sisters'],
  'b2-09': ['Attached pronouns', 'The verb of wonder'],
  'b2-10': ['The present tense'],
  'b2-11': ['The present tense', 'The future tense'],
  'b2-12': ['The present tense', 'Adverbs of time and place'],
  'b2-14': ['The command'],
  'b2-15': ['The command', 'Particles of jazm'],
  'b2-17': ['Particles of nasb'],
  'b2-18': ['Particles of nasb', 'Particles of jarr'],
  'b2-19': ['Particles of nasb', 'Negation'],
  'b2-20': ['The dual'],
  'b2-21': ['Particles of jazm', 'Negation'],
  'b2-23': ['The sound masculine plural', 'Numbers'],
  'b2-24': ['Numbers'],
  'b2-25': ['Kana and her sisters', 'Attached pronouns'],
  'b2-26': ['The mithal and the lafif'],
  'b2-27': ['The hollow verb'],
  'b2-28': ['The defective verb'],
  'b2-29': ['Idgham'],
  'b2-30': ['Verb and doer agreement', 'The dual'],
  'b2-31': ['The description'],
  'b3-01': ['Mu\'rab and mabni'],
  'b3-02': ['The hal'],
  'b3-03': ['The deputy doer'],
  'b3-04': ['The active participle'],
  'b3-05': ['The deputy doer', 'The object'],
  'b3-06': ['Nouns of time and place'],
  'b3-07': ['The noun of instrument'],
  'b3-08': ['The kinds of definite noun', 'Calling someone'],
  'b3-09': ['The idafa'],
  'b3-10': ['Sentences in i‘rab'],
  'b3-11': ['Sentences in i‘rab'],
  'b3-12': ['Adverbs of time and place', 'Conditional particles'],
  'b3-13': ['Particles of jazm'],
  'b3-14': ['The conditional sentence'],
  'b3-15': ['The conditional sentence', 'Conditional particles'],
  'b3-16': ['The derived verb forms'],
  'b3-17': ['The derived verb forms'],
  'b3-18': ['Transitive and intransitive'],
  'b3-19': ['The derived verb forms'],
  'b3-20': ['The derived verb forms'],
  'b3-21': ['The derived verb forms'],
  'b3-22': ['The derived verb forms'],
  'b3-23': ['The derived verb forms'],
  'b3-24': ['Fixed verbs'],
  'b3-25': ['The derived verb forms'],
  'b3-26': ['Four-letter verbs'],
  'b3-27': ['Pronouns'],
  'b3-28': ['The absolute object'],
  'b3-29': ['The object of purpose'],
  'b3-30': ['The tamyiz'],
  'b3-31': ['The hal'],
  'b3-32': ['The exception'],
  'b3-33': ['The nun of emphasis'],
};

/** Chapters with no clear roadmap rule: script, look-back, and the ones not matched by hand. */
export const NO_MATCH: readonly string[] = [
  'g-01', 'g-02', 'g-03', 'g-04', 'g-05', 'g-06', 'g-07', 'g-08', 'g-09', 'g-10',
  'b1-10', 'b1-21',
  'b2-08', 'b2-13', 'b2-16', 'b2-22',
  'b3-34',
];

/** The rule id (`r001`…) for a title. Throws for an unknown title, so a typo fails the tests. */
export function ruleIdForTitle(title: string): string {
  const rule = RULES.find((r) => r.title === title);
  if (!rule) throw new Error(`No roadmap rule titled "${title}"`);
  return rule.id;
}

/** Rule ids for each mapped chapter. */
export const RUNG_RULE_IDS: Readonly<Record<string, readonly string[]>> = Object.fromEntries(
  Object.entries(RUNG_RULES).map(([rung, titles]) => [rung, titles.map(ruleIdForTitle)]),
);
