/**
 * A tiny Markdown reader for the in-app legal texts (docs/PRIVACY.md and friends).
 *
 * Supported:
 * - `# ` heading (h1) and `## ` heading (h2), one line each;
 * - `- ` list items (li);
 * - paragraphs (p), separated by blank lines;
 * - wrapped lines, joined to the paragraph or list item above them;
 * - `<!-- ... -->` comment lines, skipped (single-line only).
 *
 * Inline: `**bold**` and `` `code` `` markers are stripped to plain text; a `[label](url)` link
 * reads as `label (url)`.
 * Anything else (### and deeper headings, numbered lists, tables, images, emphasis with `_`/`*`,
 * block quotes, code fences) is not interpreted and renders as plain paragraph text.
 */
export type Block =
  | { kind: 'h1' | 'h2' | 'p' | 'li'; text: string };

/** Strips the inline markers we do not render (bold, code) and writes a link as its label and address. */
const plain = (s: string) =>
  s.replace(/\*\*/g, '').replace(/`/g, '').replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '$1 ($2)');

/**
 * Parses the small Markdown subset of the legal texts: `#`/`##` headings, `- ` list items
 * and paragraphs separated by blank lines. Wrapped lines join into the item above them.
 */
export function parseMarkdown(source: string): Block[] {
  const blocks: Block[] = [];
  let open = false; // the last block can still take a wrapped line
  for (const raw of source.split('\n')) {
    const line = raw.trim();
    if (line === '' || line.startsWith('<!--')) {
      open = false;
    } else if (line.startsWith('## ')) {
      blocks.push({ kind: 'h2', text: plain(line.slice(3)) });
      open = false;
    } else if (line.startsWith('# ')) {
      blocks.push({ kind: 'h1', text: plain(line.slice(2)) });
      open = false;
    } else if (line.startsWith('- ')) {
      blocks.push({ kind: 'li', text: plain(line.slice(2)) });
      open = true;
    } else if (open) {
      blocks[blocks.length - 1].text += ` ${plain(line)}`;
    } else {
      blocks.push({ kind: 'p', text: plain(line) });
      open = true;
    }
  }
  return blocks;
}
