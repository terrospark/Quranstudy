import type { Block } from './tafsirBlocks';

const text = (block: Block) => block.runs.map((run) => run.text).join('').trim();

/** One part to read at a time: a new part starts at each heading, or after `max` passages. */
export function tafsirParts(blocks: Block[], max = 6): Block[][] {
  const parts: Block[][] = [];
  let part: Block[] = [];
  for (const block of blocks) {
    if (part.length > 0 && (block.kind === 'h' || part.length >= max)) {
      parts.push(part);
      part = [];
    }
    part.push(block);
  }
  if (part.length) parts.push(part);
  return parts;
}

/** The heading a part opens with; null when it opens with a passage. */
export function partHeading(part: Block[] | undefined): string | null {
  const first = part?.[0];
  return first && first.kind === 'h' ? text(first) || null : null;
}
