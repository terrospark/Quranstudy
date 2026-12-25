import { contrast } from '../../theme/contrast';
import type { TafsirReadingStyle } from '../../theme/readingStyles';
import { copy } from '../../copy';

export type TajweedRule =
  | 'ham_wasl'
  | 'slnt'
  | 'laam_shamsiyah'
  | 'madda_normal'
  | 'madda_permissible'
  | 'madda_necessary'
  | 'madda_obligatory'
  | 'qalaqah'
  | 'ikhafa'
  | 'ikhafa_shafawi'
  | 'iqlab'
  | 'idgham_ghunnah'
  | 'idgham_wo_ghunnah'
  | 'idgham_mutajanisayn'
  | 'idgham_mutaqaribayn'
  | 'idgham_shafawi'
  | 'ghunnah';

const RULE_COLOURS: Record<TajweedRule, string> = {
  ham_wasl: '#606770',
  slnt: '#606770',
  laam_shamsiyah: '#606770',
  madda_normal: '#537FFF',
  madda_permissible: '#4050FF',
  madda_necessary: '#000EBC',
  madda_obligatory: '#2144C1',
  qalaqah: '#DD0008',
  ikhafa: '#9400A8',
  ikhafa_shafawi: '#D500B7',
  iqlab: '#26BFFD',
  idgham_ghunnah: '#169777',
  idgham_wo_ghunnah: '#169200',
  idgham_mutajanisayn: '#606770',
  idgham_mutaqaribayn: '#606770',
  idgham_shafawi: '#58B800',
  ghunnah: '#FF7E1E',
};

// Each of these builds the whole group of texts when read, so read each group once, not per rule.
const { tajweedRuleNames: names, tajweedRuleDescriptions: descriptions, tajweedRuleExamples: examples } = copy;

export const TAJWEED_RULES = (Object.keys(RULE_COLOURS) as TajweedRule[]).map((rule) => ({
  rule,
  name: names[rule],
  description: descriptions[rule],
  colour: RULE_COLOURS[rule],
  example: examples[rule],
}));

export type TajweedSegment = { text: string; rule?: TajweedRule };

interface MarkupTag {
  name: string;
  closing: boolean;
  className?: string;
}

const isSpace = (c: string) => c === ' ' || c === '\n' || c === '\r' || c === '\t' || c === '\f';

/** Finds the end of one tag, respecting quoted attribute values. */
function tagEnd(markup: string, from: number): number {
  let quote = '';
  for (let i = from; i < markup.length; i += 1) {
    const c = markup[i]!;
    if (quote) {
      if (c === quote) quote = '';
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === '>') {
      return i;
    }
  }
  return -1;
}

/** Small attribute scanner: accepts both class=value and class="value" without decoding entities. */
function readTag(markup: string, start: number, end: number): MarkupTag | null {
  let i = start + 1;
  const closing = markup[i] === '/';
  if (closing) i += 1;
  while (i < end && isSpace(markup[i]!)) i += 1;
  const nameStart = i;
  while (i < end && !isSpace(markup[i]!) && markup[i] !== '/' && markup[i] !== '>') i += 1;
  if (i === nameStart) return null;
  const name = markup.slice(nameStart, i).toLowerCase();
  let className: string | undefined;
  while (i < end) {
    while (i < end && (isSpace(markup[i]!) || markup[i] === '/')) i += 1;
    const attrStart = i;
    while (i < end && !isSpace(markup[i]!) && markup[i] !== '=' && markup[i] !== '/') i += 1;
    if (i === attrStart) break;
    const attrName = markup.slice(attrStart, i).toLowerCase();
    while (i < end && isSpace(markup[i]!)) i += 1;
    if (markup[i] !== '=') continue;
    i += 1;
    while (i < end && isSpace(markup[i]!)) i += 1;
    let value = '';
    if (markup[i] === '"' || markup[i] === "'") {
      const quote = markup[i++]!;
      const valueStart = i;
      while (i < end && markup[i] !== quote) i += 1;
      value = markup.slice(valueStart, i);
      if (i < end) i += 1;
    } else {
      const valueStart = i;
      while (i < end && !isSpace(markup[i]!) && markup[i] !== '/') i += 1;
      value = markup.slice(valueStart, i);
    }
    if (attrName === 'class') className = value;
  }
  return { name, closing, ...(className === undefined ? {} : { className }) };
}

const ruleSet = new Set<string>(Object.keys(RULE_COLOURS));

function findEndSpan(markup: string, from: number): number {
  let depth = 1;
  let cursor = from;
  while (cursor < markup.length) {
    const open = markup.indexOf('<', cursor);
    if (open < 0) return markup.length;
    const end = tagEnd(markup, open + 1);
    if (end < 0) return markup.length;
    const tag = readTag(markup, open, end);
    if (tag?.name === 'span') {
      if (tag.closing) depth -= 1;
      else depth += 1;
      if (depth === 0) return end + 1;
    }
    cursor = end + 1;
  }
  return markup.length;
}

/**
 * Turns Quran Foundation's inline markup into text runs. Tags and entities are not decoded;
 * unknown rules remain uncoloured, while a `span.end` and its contents are omitted.
 */
export function parseTajweed(markup: string): TajweedSegment[] {
  const segments: TajweedSegment[] = [];
  const stack: { name: string; previous?: TajweedRule }[] = [];
  let active: TajweedRule | undefined;
  let cursor = 0;

  const append = (text: string) => {
    if (!text) return;
    const last = segments[segments.length - 1];
    if (last && last.rule === active) last.text += text;
    else segments.push({ text, ...(active ? { rule: active } : {}) });
  };

  while (cursor < markup.length) {
    const open = markup.indexOf('<', cursor);
    if (open < 0) {
      append(markup.slice(cursor));
      break;
    }
    append(markup.slice(cursor, open));
    const end = tagEnd(markup, open + 1);
    if (end < 0) {
      append(markup.slice(open));
      break;
    }
    const tag = readTag(markup, open, end);
    if (!tag) {
      cursor = end + 1;
      continue;
    }
    if (!tag.closing && tag.name === 'span' && tag.className === 'end') {
      cursor = findEndSpan(markup, end + 1);
      continue;
    }
    if (tag.closing) {
      for (let i = stack.length - 1; i >= 0; i -= 1) {
        if (stack[i]!.name === tag.name) {
          active = stack[i]!.previous;
          stack.length = i;
          break;
        }
      }
    } else {
      stack.push({ name: tag.name, previous: active });
      if (tag.name === 'rule' || tag.name === 'tajweed') {
        active = tag.className && ruleSet.has(tag.className) ? (tag.className as TajweedRule) : undefined;
      }
    }
    cursor = end + 1;
  }
  return segments;
}

const REFERENCE_BACKGROUNDS: Record<TafsirReadingStyle, string> = {
  classic: '#F9F5EF',
  paper: '#F4ECD8',
  easy: '#F9F5EF',
  night: '#15171A',
  highContrast: '#FFFFFF',
};

function luminance(hex: string): number {
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const linear = rgb.map((n) => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4));
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
}

function mix(hex: string, target: string, amount: number): string {
  const channels = [1, 3, 5].map((i) => {
    const a = parseInt(hex.slice(i, i + 2), 16);
    const b = parseInt(target.slice(i, i + 2), 16);
    return Math.round(a + (b - a) * amount).toString(16).padStart(2, '0');
  });
  return `#${channels.join('')}`.toUpperCase();
}

const TAJWEED_COLOUR_CACHE = new Map<string, string>();

/**
 * Moves a palette colour (optionally harmonized with an active `glowTint`) toward black or white
 * only as far as needed for WCAG AA contrast on `background`. Memoized so the 24-step sRGB
 * contrast solver runs at most once per unique `(rule, readerStyle, background, glowTint, glowMix)`.
 */
export function tajweedColour(
  rule: TajweedRule,
  readerStyle: TafsirReadingStyle,
  background = REFERENCE_BACKGROUNDS[readerStyle],
  glowTint?: string,
  glowMix = 0.28,
): string {
  const cacheKey = `${rule}|${readerStyle}|${background}|${glowTint ?? ''}|${glowMix}`;
  const cached = TAJWEED_COLOUR_CACHE.get(cacheKey);
  if (cached !== undefined) return cached;

  const raw = RULE_COLOURS[rule];
  const validGlow = glowTint && /^#[0-9A-Fa-f]{6}$/.test(glowTint) ? glowTint : undefined;
  const clampedMix = Math.max(0, Math.min(0.65, glowMix));
  const original = validGlow && clampedMix > 0 ? mix(raw, validGlow, clampedMix) : raw;
  if (contrast(original, background) >= 4.5) {
    TAJWEED_COLOUR_CACHE.set(cacheKey, original);
    return original;
  }
  const target = luminance(background) > 0.5 ? '#000000' : '#FFFFFF';
  let low = 0;
  let high = 1;
  for (let i = 0; i < 24; i += 1) {
    const middle = (low + high) / 2;
    if (contrast(mix(original, target, middle), background) >= 4.5) high = middle;
    else low = middle;
  }
  const resolved = mix(original, target, high);
  TAJWEED_COLOUR_CACHE.set(cacheKey, resolved);
  return resolved;
}
