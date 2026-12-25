import { IntlMessageFormat } from 'intl-messageformat';
import { languages, loaders, type LanguageCode, type MessageKey } from './generated/catalog';
import { ensurePluralRules } from './polyfills';

type Params = Record<string, string | number>;

const listed = new Set<string>(languages.map((l) => l.code));
const messages = new Map<LanguageCode, Record<string, string>>();
/** Compiled messages; `null` marks one that failed to compile, so it is not retried. */
const compiled = new Map<string, IntlMessageFormat | null>();
const warned = new Set<string>();

function messagesFor(code: LanguageCode): Record<string, string> {
  let m = messages.get(code);
  if (!m) {
    ensurePluralRules(code);
    m = loaders[code]?.() ?? {};
    messages.set(code, m);
  }
  return m;
}

/** The language itself, then its base language if we list one, then English. */
function chain(code: LanguageCode): LanguageCode[] {
  const out: LanguageCode[] = [code];
  const base = code.split('-')[0];
  if (base !== code && listed.has(base)) out.push(base as LanguageCode);
  if (code !== 'en') out.push('en');
  return out;
}

/**
 * The characters that mean something to the message parser: arguments, tags and quoting. Text
 * with none of them always formats to itself, so it is returned as it is. Most messages are like
 * that, and parsing each one was a visible part of the app's opening time.
 */
const MESSAGE_SYNTAX = /[{}<>']/;

function compile(code: LanguageCode, key: MessageKey): IntlMessageFormat | null | undefined {
  const id = `${code}\u0000${key}`;
  if (compiled.has(id)) return compiled.get(id);
  const source = messagesFor(code)[key];
  if (source === undefined) return undefined;
  let result: IntlMessageFormat | null;
  try {
    // Western digits in every language, so counts match src/format.ts.
    result = new IntlMessageFormat(source, `${code}-u-nu-latn`);
  } catch {
    result = null;
  }
  compiled.set(id, result);
  return result;
}

/**
 * The interface text for `key` in `code`, with `params` filled in. Falls back to English for a
 * missing or broken translation, and to the key itself if English has none. Never throws.
 */
export function formatMessage(code: LanguageCode, key: MessageKey, params?: Params): string {
  for (const c of chain(code)) {
    const source = messagesFor(c)[key];
    if (source !== undefined && !MESSAGE_SYNTAX.test(source)) return source;
    const fmt = compile(c, key);
    if (!fmt) continue;
    try {
      return String(fmt.format(params));
    } catch {
      // A translation that compiles but fails at format time (e.g. a bad argument type).
    }
  }
  if (__DEV__ && !warned.has(key)) {
    warned.add(key);
    console.warn(`[i18n] no message for "${key}"`);
  }
  return key;
}
