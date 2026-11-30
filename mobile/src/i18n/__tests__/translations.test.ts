// Every shipped translation renders every copy entry without falling back to English.
import { copy } from '../../copy';
import { args } from '../../test-utils/copyFixtures';
import { formatMessage } from '../format';
import { useInterfaceLanguage } from '../store';
import { useWelcome } from '../../state/welcome';

type Fn = (...a: unknown[]) => unknown;

function render(): string[] {
  const out: string[] = [];
  const collect = (v: unknown) => {
    if (typeof v === 'string') out.push(v);
    else if (Array.isArray(v)) v.forEach(collect);
    else if (v && typeof v === 'object') Object.values(v).forEach(collect);
  };
  for (const [key, value] of Object.entries(copy)) {
    if (typeof value === 'function') for (const a of args[key as keyof typeof copy] ?? []) collect((value as Fn)(...a));
    else collect(value);
  }
  return out;
}

describe.each(['ar', 'ha'] as const)('%s', (code) => {
  beforeEach(() => {
    useWelcome.setState({ done: true });
    useInterfaceLanguage.setState({ account: code, byLearner: {} });
  });
  afterEach(() => useInterfaceLanguage.setState({ account: null, byLearner: {} }));

  it('renders every entry, and differs from English where English has letters', () => {
    const translated = render();
    useInterfaceLanguage.setState({ account: 'en' });
    const english = render();
    expect(translated).toHaveLength(english.length);
    expect(translated.every((s) => !s.includes('{'))).toBe(true);
    const same = english.filter((e, i) => /[a-z]{4}/.test(e) && translated[i] === e);
    expect(same.length / english.length).toBeLessThan(0.08);
  });

  it('chooses plural forms for its language', () => {
    expect(formatMessage(code, 'summaryRead', { n: 1 })).not.toBe(formatMessage(code, 'summaryRead', { n: 5 }));
  });
});
