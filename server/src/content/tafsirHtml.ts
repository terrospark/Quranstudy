/**
 * A small, dependency-free sanitiser for tafsir passages from Quran Foundation.
 *
 * The output is a strict subset of HTML that the app parses into native text runs:
 * only the tags in ALLOWED survive, with no attributes except `lang` and `class` on <span>
 * (used to mark Arabic). Everything else is reduced to its text. Scripts, styles and other
 * raw-text elements are removed with their contents. Tags are balanced and text is escaped,
 * so the result is well-formed whatever the input.
 */

const ALLOWED = new Set([
  'p',
  'br',
  'b',
  'strong',
  'i',
  'em',
  'h1',
  'h2',
  'h3',
  'h4',
  'span',
  'sup',
  'ol',
  'ul',
  'li',
  'blockquote',
]);
const VOID = new Set(['br']);
/** Elements whose whole content is dropped, not just the tag. */
const DROP_WITH_CONTENT = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'noscript',
  'template',
  'textarea',
  'title',
  'svg',
  'math',
  'select',
]);

const NAMED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, body: string) => {
    if (body[0] === '#') {
      const code =
        body[1] === 'x' || body[1] === 'X'
          ? parseInt(body.slice(2), 16)
          : parseInt(body.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    }
    return NAMED[body.toLowerCase()] ?? m;
  });
}

const escapeText = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const SAFE_ATTR = /^[a-z0-9 _-]{1,64}$/i;

function spanAttrs(raw: string): string {
  const attrs: Record<string, string> = {};
  const re = /([a-z_:][-a-z0-9_:.]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>=`]+)))?/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) {
    const name = m[1]!.toLowerCase();
    if (name !== 'lang' && name !== 'class') continue;
    const value = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '').trim();
    if (SAFE_ATTR.test(value) && !(name in attrs)) attrs[name] = value;
  }
  return ['lang', 'class']
    .filter((n) => n in attrs)
    .map((n) => ` ${n}="${attrs[n]}"`)
    .join('');
}

export function sanitizeTafsirHtml(input: string): string {
  let out = '';
  const open: string[] = [];
  let i = 0;
  const n = input.length;

  const text = (s: string) => {
    out += escapeText(decodeEntities(s));
  };

  while (i < n) {
    const lt = input.indexOf('<', i);
    if (lt === -1) {
      text(input.slice(i));
      break;
    }
    text(input.slice(i, lt));
    i = lt;

    if (input.startsWith('<!--', i)) {
      const end = input.indexOf('-->', i + 4);
      i = end === -1 ? n : end + 3;
      continue;
    }
    const tag = /^<(\/?)([a-z][a-z0-9]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/i.exec(input.slice(i));
    if (!tag) {
      if (/^<[!?]/.test(input.slice(i, i + 2))) {
        const end = input.indexOf('>', i);
        i = end === -1 ? n : end + 1;
        continue;
      }
      out += '&lt;';
      i += 1;
      continue;
    }
    i += tag[0].length;
    const closing = tag[1] === '/';
    const name = tag[2]!.toLowerCase();
    const attrs = tag[3] ?? '';

    if (DROP_WITH_CONTENT.has(name)) {
      if (!closing && !/\/\s*$/.test(attrs)) {
        const end = new RegExp(`</${name}\\s*>`, 'i').exec(input.slice(i));
        i = end ? i + end.index + end[0].length : n;
      }
      continue;
    }
    if (!ALLOWED.has(name)) continue;

    if (VOID.has(name)) {
      if (!closing) out += `<${name}/>`;
      continue;
    }
    if (!closing) {
      out += `<${name}${name === 'span' ? spanAttrs(attrs) : ''}>`;
      open.push(name);
      continue;
    }
    const at = open.lastIndexOf(name);
    if (at === -1) continue;
    while (open.length > at) out += `</${open.pop()}>`;
  }
  while (open.length) out += `</${open.pop()}>`;
  return out;
}
