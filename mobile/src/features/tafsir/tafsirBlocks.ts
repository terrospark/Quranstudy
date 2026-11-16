/**
 * Turns the server's sanitised tafsir HTML into blocks of styled text runs that the app
 * renders as native Text. Arabic is detected by script, because Quran Foundation passages
 * often quote Arabic in plain paragraphs with no markup.
 */

export type BlockKind = 'p' | 'h' | 'li' | 'quote';

export interface Run {
  text: string;
  bold?: boolean;
  italic?: boolean;
  sup?: boolean;
  arabic?: boolean;
  /** Explicitly marked Arabic text, usually a Quran quotation. */
  quranQuote?: boolean;
  link?: boolean;
}

export interface Block {
  kind: BlockKind;
  /** Mostly Arabic: laid out right to left in the Quran font. */
  rtl: boolean;
  runs: Run[];
  /** "1." or "•" for list items. */
  bullet?: string;
}

const ARABIC = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;
const LATIN = /[A-Za-z]/;
/** Characters that belong to whichever script surrounds them. */
const NEUTRAL = /[\s\d.,;:!?()[\]{}"'«»\-–—…*/]/;

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, b: string) => {
    if (b[0] === '#') {
      const n = b[1] === 'x' || b[1] === 'X' ? parseInt(b.slice(2), 16) : parseInt(b.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
    }
    return NAMED[b.toLowerCase()] ?? m;
  });

/** Splits text into Arabic and non-Arabic runs; neutral characters join the run they sit in. */
export function splitScripts(text: string): { text: string; arabic: boolean }[] {
  const out: { text: string; arabic: boolean }[] = [];
  let cur = '';
  let curArabic: boolean | null = null;
  for (const ch of text) {
    const kind = ARABIC.test(ch) ? true : NEUTRAL.test(ch) ? null : false;
    if (kind === null || curArabic === null || kind === curArabic) {
      cur += ch;
      if (kind !== null) curArabic = kind;
      continue;
    }
    // A switch: trailing spaces stay with the run they follow.
    out.push({ text: cur, arabic: curArabic });
    cur = ch;
    curArabic = kind;
  }
  if (cur) out.push({ text: cur, arabic: curArabic ?? false });
  return out;
}

function isRtl(runs: Run[]): boolean {
  let arabic = 0;
  let latin = 0;
  for (const r of runs) {
    for (const ch of r.text) {
      if (ARABIC.test(ch)) arabic++;
      else if (LATIN.test(ch)) latin++;
    }
  }
  return arabic > latin;
}

const BLOCK_TAGS: Record<string, BlockKind> = {
  p: 'p', h1: 'h', h2: 'h', h3: 'h', h4: 'h', li: 'li', blockquote: 'quote',
};

export function tafsirBlocks(html: string): Block[] {
  const blocks: Block[] = [];
  let current: Block | null = null;
  const marks = { bold: 0, italic: 0, sup: 0, arabic: 0, link: 0 };
  const containers: BlockKind[] = [];
  const lists: { ordered: boolean; n: number }[] = [];
  const spanArabic: boolean[] = [];

  const finish = () => {
    if (!current) return;
    // Trim the block's edges and drop it if nothing is left.
    const runs = current.runs;
    if (runs.length) {
      runs[0]!.text = runs[0]!.text.replace(/^\s+/, '');
      runs[runs.length - 1]!.text = runs[runs.length - 1]!.text.replace(/\s+$/, '');
    }
    current.runs = runs.filter((r) => r.text.length > 0);
    if (current.runs.length) {
      current.rtl = isRtl(current.runs);
      blocks.push(current);
    }
    current = null;
  };

  const start = (kind: BlockKind, bullet?: string) => {
    finish();
    current = { kind, rtl: false, runs: [], ...(bullet ? { bullet } : {}) };
  };

  const add = (raw: string) => {
    const text = decode(raw).replace(/\s+/g, ' ');
    if (!text) return;
    if (!current) {
      if (!text.trim()) return;
      start(containers[containers.length - 1] ?? 'p');
    }
    for (const part of splitScripts(text)) {
      const run: Run = { text: part.text };
      if (marks.bold) run.bold = true;
      if (marks.italic) run.italic = true;
      if (marks.sup) run.sup = true;
      if (part.arabic || marks.arabic) run.arabic = true;
      if (marks.arabic) run.quranQuote = true;
      if (marks.link) run.link = true;
      const prev = current!.runs[current!.runs.length - 1];
      if (
        prev &&
        !!prev.bold === !!run.bold &&
        !!prev.italic === !!run.italic &&
        !!prev.sup === !!run.sup &&
        !!prev.arabic === !!run.arabic &&
        !!prev.quranQuote === !!run.quranQuote &&
        !!prev.link === !!run.link
      ) {
        prev.text += run.text;
      } else {
        current!.runs.push(run);
      }
    }
  };

  const re = /<(\/?)([a-z0-9]+)([^>]*)>|([^<]+)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    if (m[4] !== undefined) {
      add(m[4]);
      continue;
    }
    const closing = m[1] === '/';
    const name = m[2]!.toLowerCase();
    const attrs = m[3] ?? '';
    if (name === 'br') {
      if (current) (current as Block).runs.push({ text: '\n' });
      continue;
    }
    if (name === 'a') marks.link += closing ? -1 : 1;
    else if (name === 'b' || name === 'strong') marks.bold += closing ? -1 : 1;
    else if (name === 'i' || name === 'em') marks.italic += closing ? -1 : 1;
    else if (name === 'sup') marks.sup += closing ? -1 : 1;
    else if (name === 'span') {
      if (closing) {
        if (spanArabic.pop()) marks.arabic -= 1;
      } else {
        const ar = /lang="ar"|class="[^"]*\b(arabic|ar|qpc)\b/i.test(attrs);
        spanArabic.push(ar);
        if (ar) marks.arabic += 1;
      }
    } else if (name === 'ol' || name === 'ul') {
      if (closing) lists.pop();
      else lists.push({ ordered: name === 'ol', n: 0 });
      finish();
    } else if (name in BLOCK_TAGS) {
      const kind = BLOCK_TAGS[name]!;
      if (closing) {
        finish();
        if (kind === 'quote' || kind === 'li') containers.pop();
      } else if (kind === 'li') {
        const list = lists[lists.length - 1];
        const bullet = list?.ordered ? `${++list.n}.` : '•';
        containers.push('li');
        start('li', bullet);
      } else if (kind === 'quote') {
        containers.push('quote');
        finish();
      } else {
        // A paragraph inside a quote keeps the quote's look.
        start(kind === 'p' ? (containers[containers.length - 1] === 'quote' ? 'quote' : 'p') : kind);
      }
    }
    for (const k of Object.keys(marks) as (keyof typeof marks)[]) marks[k] = Math.max(0, marks[k]);
  }
  finish();
  return blocks;
}

/** The plain text of a passage, for screen readers and previews. */
export const blocksText = (blocks: Block[]) => blocks.map((b) => b.runs.map((r) => r.text).join('')).join('\n\n');

/** Words per minute is deliberately conservative for a commentary passage. */
export function readingTime(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

/** Keep long Moderate/Detailed passages approachable without losing any source text. */
export function chunkTafsirBlocks(blocks: Block[], maxParagraphs = 4, maxWords = 1200): Block[][] {
  if (blocks.length === 0) return [];
  const chunks: Block[][] = [];
  let chunk: Block[] = [];
  let paragraphs = 0;
  let words = 0;

  for (const block of blocks) {
    chunk.push(block);
    const text = block.runs.map((run) => run.text).join('');
    words += text.trim().split(/\s+/).filter(Boolean).length;
    if (block.kind === 'p') paragraphs += 1;
    if (paragraphs >= maxParagraphs || words >= maxWords) {
      chunks.push(chunk);
      chunk = [];
      paragraphs = 0;
      words = 0;
    }
  }
  if (chunk.length) chunks.push(chunk);
  return chunks;
}
