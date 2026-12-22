import { loaders, type MessageKey } from '../../i18n/generated/catalog';
import { t } from '../../i18n/store';
import type { WordGrammar } from '../../api/roots';
import { copy } from '../../copy';

/**
 * The server names grammar in English ('proper noun', 'wa- (and)', '3rd person'). These give a
 * Learner the same term in their language, from grammarTerm.* in shared/strings; a term the
 * catalog does not know is shown as the server sent it.
 */

const ROMAN: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12 };

/** True where the interface has no grammar terms of its own, English included: the server's words are shown untouched. */
export const grammarIsEnglish = () => t('grammarTerm.verb') === 'verb';

/** 'wa- (and)' to 'wa_and', the way shared/strings names the term. */
function slug(term: string): string {
  const plain = term.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return /^\d/.test(plain) ? `p_${plain}` : plain;
}

/** The catalog key for a server term, or null when there is none. */
export function grammarTermKey(term: string): MessageKey | null {
  const key = `grammarTerm.${slug(term)}`;
  return key in loaders.en() ? (key as MessageKey) : null;
}

export function grammarTerm(term: string): string {
  if (grammarIsEnglish()) return term;
  const form = /^verb \(form ([IVX]+)\)$/.exec(term)?.[1];
  if (form) return t('grammarTerm.verb_form', { n: ROMAN[form] ?? form });
  const key = grammarTermKey(term);
  return key ? t(key) : term;
}

const capital = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/** The term with a capital first letter, for a chip or badge; '' when there is none. */
export const grammarTitle = (term: string | null | undefined) => (term ? capital(grammarTerm(term)) : '');

/** The badge for a word's form; null for the server's catch-all 'word'. */
export const formBadgeText = (formLabel: string | null | undefined) => (formLabel && formLabel !== 'word' ? grammarTitle(formLabel) : null);

const NAHW_CASE: Record<string, string> = {
  nominative: 'Rafʿ (Nominative)',
  accusative: 'Naṣb (Accusative)',
  genitive: 'Jarr (Genitive)',
};

const NAHW_STATE: Record<string, string> = {
  definite: 'Maʿrifah (Definite)',
  indefinite: 'Nakirah (Indefinite)',
  construct: 'Muḍāf (Construct)',
};

/** Everything known about a word's grammar, one chip each. */
export function grammarChips(grammar: WordGrammar): string[] {
  const english = grammarIsEnglish();
  const nahw = (names: Record<string, string>, value: string | null) => (value ? ((english && names[value]) || grammarTitle(value)) : '');
  const { verbForm, participle } = grammar;
  const chips = [
    grammarTitle(grammar.pos),
    verbForm ? t('grammarTerm.form', { n: english ? verbForm : (ROMAN[verbForm] ?? verbForm) }) : '',
    grammarTitle(grammar.aspect),
    grammarTitle(grammar.person),
    grammarTitle(grammar.gender),
    grammarTitle(grammar.number),
    grammarTitle(grammar.mood),
    grammarTitle(grammar.voice),
    nahw(NAHW_CASE, grammar.case),
    nahw(NAHW_STATE, grammar.state),
    // 'active' alone names a verb's voice, so a participle needs its full name outside English.
    participle ? grammarTitle(english ? participle : `${participle} participle`) : '',
    grammar.verbalNoun ? copy.grammarVerbalNoun : '',
    ...(grammar.prefixes ?? []).map((prefix) => `${copy.grammarPrefix} · ${grammarTerm(prefix)}`),
    ...(grammar.suffixes ?? []).map((suffix) => `${copy.grammarSuffix} · ${grammarTerm(suffix)}`),
  ];
  return [...new Set(chips.filter(Boolean))];
}

/** One line about a word's grammar. The server's own sentence is English; elsewhere the chips stand in for it. */
export const grammarLine = (grammar: WordGrammar) => (grammarIsEnglish() ? grammar.line : grammarChips(grammar).join(' · '));
