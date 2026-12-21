import type { HisnItem } from './types';

export interface ShareTextOptions {
  /** True in the Arabic interface: the reference is the book's Arabic one there. */
  arabicInterface: boolean;
  /** What the Learner sees on the page: the copy follows it. */
  showTranslit: boolean;
  showMeaning: boolean;
  /** "Quran · 2:255": how a passage of the Quran is named. */
  quranLabel: (key: string) => string;
  /** "— Jariya": the line that ends the text. */
  signature: string;
}

/** "2:255", "2:285–286": the passage as the page's panel names it. */
function passage(chapter: number, from: number, to: number): string {
  return from === to ? `${chapter}:${from}` : `${chapter}:${from}–${to}`;
}

/**
 * The dhikr as plain text for the clipboard: each text part's Arabic, transliteration and meaning
 * as the page shows them, then the book's reference, then the signature. A passage of the Quran
 * is named by its reference alone ("Quran · 2:255") and never copied, whatever its words: the
 * Quran's Arabic comes only from QF, drawn on the page, and is not pasted out of it.
 */
export function dhikrShareText(item: HisnItem, o: ShareTextOptions): string {
  const blocks: string[] = [];
  for (const part of item.parts) {
    if (part.kind === 'text') {
      const lines = [part.ar, o.showTranslit ? part.translit ?? '' : '', o.showMeaning ? part.en : ''].map((l) => l.trim()).filter(Boolean);
      if (lines.length) blocks.push(lines.join('\n'));
    } else if (part.kind === 'quran') {
      blocks.push(o.quranLabel(passage(part.chapter, part.from, part.to)));
    } else if (part.kind === 'read') {
      blocks.push(o.quranLabel(part.surahs.join(', ')));
    }
  }
  const source = (o.arabicInterface ? item.source?.ar ?? item.source?.en : item.source?.en ?? item.source?.ar)?.trim();
  if (source) blocks.push(source);
  blocks.push(o.signature);
  return blocks.join('\n\n');
}
