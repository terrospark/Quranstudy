import { copy } from '../../copy';
import type { TipId } from '../../state/tips';
import { shellText } from '../reader/text/shell';

export type HintId =
  | 'reader.ayah'
  | 'reader.listen'
  | 'reader.mode'
  | 'reader.surah'
  | 'reader.page'
  | 'reader.voice'
  | 'tafsir.size'
  | 'practice.word';
export type HintScreen = 'reader' | 'tafsir' | 'practice';
/** Where the bubble sits: above the dock, under the header, or in the flow of the screen. */
export type HintRegion = 'aboveDock' | 'underHeader' | 'inline';
/** A control that can report where it is, so the bubble can point at it. */
export type HintAnchor = 'play' | 'panel' | 'mic';
export interface HintDef {
  id: HintId;
  screen: HintScreen;
  region: HintRegion;
  anchor?: HintAnchor;
  /**
   * The old one-flag-per-screen tip that already taught this. The old Reader cards closed at the
   * first word tap, so that flag says the person has tapped a word and nothing about the rest.
   */
  legacy?: TipId;
}

/** In the order a person meets them. */
export const HINTS: readonly HintDef[] = [
  { id: 'reader.ayah', screen: 'reader', region: 'aboveDock', legacy: 'reader' },
  { id: 'reader.listen', screen: 'reader', region: 'aboveDock', anchor: 'play' },
  { id: 'reader.mode', screen: 'reader', region: 'underHeader' },
  { id: 'reader.surah', screen: 'reader', region: 'underHeader' },
  { id: 'reader.page', screen: 'reader', region: 'aboveDock', anchor: 'panel' },
  { id: 'reader.voice', screen: 'reader', region: 'aboveDock', anchor: 'mic' },
  { id: 'tafsir.size', screen: 'tafsir', region: 'inline', legacy: 'tafsir' },
  { id: 'practice.word', screen: 'practice', region: 'inline', legacy: 'practice' },
];

const READER_TIP: Partial<Record<HintId, number>> = {
  'reader.ayah': 0,
  'reader.listen': 1,
  'reader.mode': 2,
  'reader.surah': 3,
  'reader.page': 4,
  'reader.voice': 5,
};

/** Read when called, not at load: the Interface Language can change while the app runs. */
export function hintText(id: HintId): { title?: string; body: string } {
  const tip = READER_TIP[id];
  if (tip !== undefined) return shellText.tips[tip];
  if (id === 'tafsir.size') return { body: copy.tafsirTip };
  return { body: copy.practiceTip };
}
