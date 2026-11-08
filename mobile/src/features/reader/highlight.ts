import { withAlpha } from '../../theme/contrast';
import type { Jariya } from '../../theme/palettes';

/**
 * Follow-along colours: a tinted pill behind the current word and a softer band
 * behind the current ayah. The Quran text itself keeps its ink colour.
 * `clear` is the accent at 0%, the resting state the highlights fade from and to.
 */
export function verseHighlight(t: Jariya): { word: string; band: string; clear: string } {
  return { word: withAlpha(t.accent, 0.26), band: withAlpha(t.accent, 0.09), clear: withAlpha(t.accent, 0) };
}
