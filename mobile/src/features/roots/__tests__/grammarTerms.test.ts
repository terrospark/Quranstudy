import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { WordGrammar } from '../../../api/roots';
import { loaders, type MessageKey } from '../../../i18n/generated/catalog';
import { useInterfaceLanguage } from '../../../i18n/store';
import { useWelcome } from '../../../state/welcome';
import { formBadgeText, grammarChips, grammarLine, grammarTerm, grammarTermKey } from '../grammarTerms';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const speak = (code: 'ar' | null) => useInterfaceLanguage.setState({ account: code, byLearner: {} });
beforeEach(() => {
  useWelcome.setState({ done: true });
  speak(null);
});
afterAll(() => speak(null));

/** The English terms the server can send, read from its own tables. */
function serverTerms(): string[] {
  const roots = join(__dirname, '../../../../../server/src/roots');
  const grammar = readFileSync(join(roots, 'grammar.ts'), 'utf8');
  const tables = ['POS_NAMES', 'ASPECTS', 'MOODS', 'CASES', 'STATES', 'PREFIX_NAMES', 'SUFFIX_NAMES', 'PRONOUN_SUFFIX_NAMES', 'MAQAM_NAMES'];
  const named = tables.flatMap((name) => {
    const body = new RegExp(`const ${name}\\b[^=]*= \\{([^}]*)\\}`).exec(grammar)?.[1] ?? '';
    const values = [...body.matchAll(/: '([^']+)'/g)].map((m) => m[1]!);
    if (!values.length) throw new Error(`${name} was not found in the server's grammar.ts`);
    return values;
  });
  const corpus = readFileSync(join(roots, 'corpus.ts'), 'utf8');
  const forms = /function formLabelFor[\s\S]*?\n\}/.exec(corpus)?.[0] ?? '';
  const labels = [...forms.matchAll(/return '([^']+)'/g)].map((m) => m[1]!);
  if (!labels.length) throw new Error('formLabelFor was not found in the server');
  const people = ['1st person', '2nd person', '3rd person', 'masculine', 'feminine', 'singular', 'dual', 'plural', 'active', 'passive'];
  return [...new Set([...named, ...labels, ...people])];
}

const verb: WordGrammar = {
  location: '1:5:2',
  lemma: null,
  pos: 'verb',
  verbForm: 'X',
  aspect: 'imperfect',
  person: '1st person',
  gender: null,
  number: 'plural',
  mood: 'indicative',
  voice: 'active',
  case: null,
  state: null,
  participle: null,
  verbalNoun: false,
  prefixes: ['wa- (and)'],
  suffixes: ['subject ending (we)'],
  line: 'Verb (form X) · imperfect',
} as WordGrammar;

describe('grammar terms', () => {
  it('knows every term the server can send, in Arabic and in Hausa', async () => {
    const [ar, ha] = [await loaders.ar!(), await loaders.ha!()] as Record<string, string>[];
    const missing = serverTerms().filter((term) => {
      const key = grammarTermKey(term) as MessageKey | null;
      return !key || !ar![key] || !ha![key];
    });
    expect(missing).toEqual([]);
  });

  it('leaves the server’s English alone', () => {
    expect(grammarTerm('wa- (and)')).toBe('wa- (and)');
    expect(grammarLine(verb)).toBe(verb.line);
    expect(grammarChips({ ...verb, case: 'accusative' })).toEqual(expect.arrayContaining(['Verb', 'Form X', 'Naṣb (Accusative)']));
    expect(formBadgeText('noun')).toBe('Noun');
    expect(formBadgeText('word')).toBeNull();
  });

  it('describes a word in Arabic with no English, its form as a digit', () => {
    speak('ar');
    expect(grammarLine(verb)).not.toMatch(/[A-Za-z]/);
    expect(grammarTerm('verb (form X)')).toMatch(/10/);
    expect(formBadgeText('noun')).toBe('اسم');
  });

  it('shows a term nobody translated as the server sent it', () => {
    speak('ar');
    expect(grammarTerm('brand new tag')).toBe('brand new tag');
  });
});
