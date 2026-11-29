import type { Reciter, ReciterSource } from '../../api/types';
import { arabicName, personKey } from './reciterNames';

/** One reciter in the picker: their name, its Arabic spelling when known, and each of their recordings. */
export interface ReciterPerson {
  key: string;
  name: string;
  arabic: string | null;
  recordings: Reciter[];
}

/** Lower-case, with Arabic vowel marks, tatweel and Latin accents dropped, so "Shuraim" and "شُرَيم" both match. */
export function foldForSearch(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ًͯ-ٰٟـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/['’`-]/g, '')
    .toLowerCase();
}

/**
 * A recording's style as listeners know it. Sources spell these differently (mp3quran.net says
 * "Almusshaf Al Mojawwad"); anything unrecognised is shown as given.
 */
export function styleLabel(style: string | null): string | null {
  const s = style?.trim();
  if (!s) return null;
  if (/mo?u?jaw+[ae]d/i.test(s)) return 'Mujawwad';
  if (/mu?o?rat+al/i.test(s)) return 'Murattal';
  if (/mu.?al+im|teach/i.test(s)) return 'Muallim';
  return s;
}

/**
 * The reciters matching every word of `query` (in the English or Arabic name, or a style), one entry
 * per person in alphabetical order, so a reciter offered by two sources appears once.
 */
export function groupPeople(reciters: readonly Reciter[], query: string): ReciterPerson[] {
  const people = new Map<string, ReciterPerson>();
  for (const r of reciters) {
    const key = personKey(r);
    const person = people.get(key);
    if (person) person.recordings.push(r);
    else people.set(key, { key, name: r.name, arabic: arabicName(r), recordings: [r] });
  }
  const words = foldForSearch(query).split(/\s+/).filter(Boolean);
  const matches = (p: ReciterPerson) => {
    const haystack = foldForSearch(
      [p.name, p.arabic ?? '', ...p.recordings.flatMap((r) => [r.name, styleLabel(r.style) ?? ''])].join(' '),
    );
    return words.every((w) => haystack.includes(w));
  };
  return [...people.values()].filter(matches).sort((a, b) => foldForSearch(a.name).localeCompare(foldForSearch(b.name)));
}

/** The pick shown above the list, so the current reciter is never lost in a long catalog. */
export function currentReciter(
  reciters: readonly Reciter[],
  id: Reciter['id'],
  kind: Reciter['kind'],
  source: ReciterSource,
): Reciter | null {
  return reciters.find((r) => r.id === id && r.kind === kind && r.source === source) ?? null;
}
