import { router } from '../../navigation/router';
import type { AyahAudio } from '../../api/types';
import { usePlayer } from '../../audio/player';

type PlayOptions = NonNullable<Parameters<ReturnType<typeof usePlayer.getState>['playChapter']>[3]>;

/** Opens the actions sheet for an ayah (long-press, the tile's menu, its Hifz badge). */
export function openAyah(verseKey: string): void {
  router.push(`/reader/ayah?key=${verseKey}`);
}

/** Opens the words-and-roots list for an ayah. */
export function openAyahWords(verseKey: string): void {
  router.push(`/reader/ayah-words?key=${verseKey}`);
}

/** Opens the word sheet for one word, by its location (surah:ayah:word). */
export function openWord(location: string): void {
  router.push(`/reader/word?loc=${location}`);
}

/**
 * Play pressed on an ayah: pauses or resumes when the recitation is already on it, otherwise
 * starts the surah's recitation there. Returns false when there is nothing to play yet.
 */
export function playOrToggleAyah(
  chapter: number,
  ayahs: AyahAudio[] | undefined,
  verseKey: string,
  options?: PlayOptions,
): boolean {
  const player = usePlayer.getState();
  if (player.chapter === chapter && player.verseKey === verseKey) {
    player.toggle();
    return true;
  }
  if (!ayahs) return false;
  void player.playChapter(chapter, ayahs, verseKey, options);
  return true;
}

/** Starts the surah's recitation at an ayah, whatever is playing now. */
export function playFromAyah(
  chapter: number,
  ayahs: AyahAudio[] | undefined,
  verseKey: string,
  options?: PlayOptions,
): boolean {
  if (!ayahs) return false;
  void usePlayer.getState().playChapter(chapter, ayahs, verseKey, options);
  return true;
}
