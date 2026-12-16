import type { Reciter } from '../../api/types';
import { copy } from '../../copy';
import { reciterTiming } from './popularReciters';
import { styleLabel, type ReciterPerson } from './reciterCatalog';
import { reciterText } from './reciterText';

export type ReciterFilter = 'all' | 'favourites' | 'Mujawwad' | 'Muallim';

/** Labels are getters, so each read follows the current Interface Language. */
export const RECITER_FILTERS: readonly { value: ReciterFilter; label: string }[] = [
  { value: 'all', get label() { return reciterText.filterAll; } },
  { value: 'favourites', get label() { return reciterText.filterFavourites; } },
  { value: 'Mujawwad', get label() { return reciterText.filterMujawwad; } },
  { value: 'Muallim', get label() { return reciterText.filterLearning; } },
];

/** The people a filter chip keeps: everyone, the hearted ones, or those with a recording in that style. */
export function filterPeople(people: readonly ReciterPerson[], filter: ReciterFilter, favourites: readonly string[]): ReciterPerson[] {
  if (filter === 'all') return [...people];
  if (filter === 'favourites') return people.filter((p) => favourites.includes(p.key));
  return people.filter((p) => p.recordings.some((r) => styleLabel(r.style) === filter));
}

/** A person's styles, each once, in the order their recordings are listed; empty when none is named. */
export function stylesOf(person: ReciterPerson): string[] {
  const styles: string[] = [];
  for (const r of person.recordings) {
    const s = styleLabel(r.style);
    if (s && !styles.includes(s)) styles.push(s);
  }
  return styles;
}

/** The line under the reciter now reading: the style in a few words, then how the text follows the voice. */
export function heroDetail(r: Reciter): string {
  const style = styleLabel(r.style);
  const note = style ? (reciterText.styleNotes[style] ?? style) : null;
  const timing = reciterTiming(r.id, r.kind, r.source);
  const follows = timing === 'word' ? reciterText.followsWords : timing === 'ayah' ? reciterText.followsAyahs : copy.reciterUntimed;
  return [note, follows].filter(Boolean).join(' · ');
}

/**
 * The line under a reciter in the list: how the text follows the voice, which is what tells reciters
 * apart, after any style other than the usual Murattal (nearly every recording is Murattal).
 */
export function rowLine(person: ReciterPerson, shown: Reciter): string {
  const timing = reciterTiming(shown.id, shown.kind, shown.source);
  const follows = timing === 'word' ? copy.reciterTimedWords : timing === 'ayah' ? copy.reciterTimedAyahs : copy.reciterUntimed;
  return [...stylesOf(person).filter((s) => s !== 'Murattal'), follows].join(' · ');
}

export function emptyLine(filter: ReciterFilter, query: string): string {
  return filter === 'favourites' && query.trim() === '' ? reciterText.noFavourites : reciterText.noMatch;
}
