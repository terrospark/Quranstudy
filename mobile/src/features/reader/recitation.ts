import { useShallow } from 'zustand/react/shallow';
import { usePlayer } from '../../audio/player';
import { nearRecited } from './glowText';
import { useFollowsRecitation } from './useFollowsRecitation';

/**
 * Where the recitation is, for every Reading Layout. Two things are told apart here, and nowhere else:
 *
 * - the **Recited ayah**: the ayah being said right now. It is nobody's while playback is paused,
 *   while the basmala before a surah plays, when the Learner has turned following off, or when the
 *   recording cannot say where each ayah is.
 * - the **recitation position**: the ayah the player is on, paused or not. Word by word marks it so
 *   the Learner can see where the play button will resume.
 */

/** The slice of the player this module reads. */
export interface RecitationState {
  verseKey: string | null;
  word: number | null;
  phase: 'recitation' | 'translation' | 'bismillah';
  playing: boolean;
  cursor: { ayahRep: number } | null;
}

/** The Recited ayah, or null when no ayah is being said. `follows` is `useFollowsRecitation()`. */
export function recitedVerseKey(s: RecitationState, follows: boolean): string | null {
  return follows && s.playing && s.phase !== 'bismillah' ? s.verseKey : null;
}

/**
 * The ayah a page should turn to: the Recited ayah, and during the basmala the ayah it leads into,
 * so the page is already there when the first ayah starts.
 */
export function followedVerseKey(s: RecitationState, follows: boolean): string | null {
  return follows && s.playing ? s.verseKey : null;
}

/** Which of these ayahs is the Recited ayah, or null. */
export function recitedAmong(s: RecitationState, follows: boolean, verseKeys: readonly string[]): string | null {
  const recited = recitedVerseKey(s, follows);
  return recited && verseKeys.includes(recited) ? recited : null;
}

/** The position's ayah when it is one of these or next to one of them, so their words stay ready to fade. */
export function positionNear(s: RecitationState, verseKeys: readonly string[]): string | null {
  return s.verseKey && verseKeys.some((key) => nearRecited(key, s.verseKey)) ? s.verseKey : null;
}

/** What one ayah's tile shows of the recitation position. */
export interface AyahPosition {
  /** The player is on this ayah, playing or paused. */
  here: boolean;
  /** The player is on this ayah and sound is coming out. */
  playing: boolean;
  /** The word being said, by its position in the ayah, when the reciter is word-timed. */
  word: number | null;
  /** Which repeat of the ayah this is, or 0. */
  ayahRep: number;
}

export function ayahPosition(s: RecitationState, verseKey: string): AyahPosition {
  const here = s.verseKey === verseKey;
  return {
    here,
    playing: here && s.playing,
    word: here ? s.word : null,
    ayahRep: here && s.cursor ? s.cursor.ayahRep : 0,
  };
}

/** The word being said in this ayah, or null: null too when `enabled` is false, so idle words never re-render. */
export function saidWord(s: RecitationState, verseKey: string, enabled: boolean): number | null {
  return enabled && s.verseKey === verseKey ? s.word : null;
}

/** The Recited ayah, whichever surah it is in. */
export function useRecitedVerseKey(): string | null {
  const follows = useFollowsRecitation();
  return usePlayer((s) => recitedVerseKey(s, follows));
}

/** The ayah a pager should be showing while the recitation plays. */
export function useFollowedVerseKey(): string | null {
  const follows = useFollowsRecitation();
  return usePlayer((s) => followedVerseKey(s, follows));
}

/**
 * Which of a line's ayahs is the Recited ayah. A line asks only about its own ayahs, so the rest of
 * the page does not re-render as the recitation moves. Pass `enabled: false` to never subscribe.
 */
export function useRecitedAmong(verseKeys: readonly string[], enabled = true): string | null {
  const follows = useFollowsRecitation();
  return usePlayer((s) => (enabled ? recitedAmong(s, follows, verseKeys) : null));
}

/** The position's ayah when it is on or beside one of these ayahs. */
export function usePositionNear(verseKeys: readonly string[], enabled = true): string | null {
  return usePlayer((s) => (enabled ? positionNear(s, verseKeys) : null));
}

/**
 * Whether this ayah should fade back: a recitation is sounding in this surah and it is on another ayah.
 * A plain boolean, so only the tiles whose answer changes re-render.
 */
export function useIsDimmed(verseKey: string, enabled: boolean): boolean {
  return usePlayer((s) => {
    if (!enabled || !s.playing || !s.verseKey || s.verseKey === verseKey) return false;
    return s.verseKey.split(':')[0] === verseKey.split(':')[0];
  });
}

/** Whether this ayah is the position's ayah or one beside it. */
export function useIsNearPosition(verseKey: string, enabled = true): boolean {
  return usePlayer((s) => enabled && nearRecited(verseKey, s.verseKey));
}

/** Only this ayah's slice of the position, so a word change re-renders the playing tile alone. */
export function useAyahPosition(verseKey: string): AyahPosition {
  return usePlayer(useShallow((s) => ayahPosition(s, verseKey)));
}

/** The word being said in this ayah. Only the playing ayah's words should pass `enabled`. */
export function useSaidWord(verseKey: string, enabled: boolean): number | null {
  return usePlayer((s) => saidWord(s, verseKey, enabled));
}
