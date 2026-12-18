import { useChapters, useVerseRange } from '../../api/queries';
import type { DailyPortionState, DailyPortionUnit } from '../../api/types';
import { copy } from '../../copy';
import { useReaderPosition } from '../../state/readerPosition';
import { useThemeSettings } from '../../theme/settings';
import { useReaderSettings } from '../reader/readerSettings';
import { portionCard } from '../river/portionCard';

/** The hero shows the portion's first ayah only when it is this short; a longer ayah is left out, never cut. */
export const HERO_ARABIC_MAX_WORDS = 10;

/** What the portion hero on Today shows; both renderers draw from this. */
export type PortionHeroView =
  /** The portion is not on the phone yet: the hero is left out (Today never shows a loading state). */
  | { kind: 'hidden' }
  | { kind: 'unset' }
  | {
      kind: 'open';
      /** "5 ayat". */
      amount: string;
      /** The first ayah of the portion, exactly as fetched, or null when it is long, missing or not known. */
      arabic: string | null;
      title: string;
      detail: string | null;
      action: string;
      path: string;
      done: number;
      goal: number;
      unit: DailyPortionUnit;
    }
  | {
      kind: 'done';
      /** "5 ayat read today". */
      read: string;
      /** "3 days flowing", or null when the learner has turned stats off. */
      streak: string | null;
      detail: string | null;
      path: string;
    };

/** Today's portion as the hero shows it. The Arabic line is optional: the hero works without it. */
export function usePortionHero(state: DailyPortionState | undefined): PortionHeroView {
  const chapters = useChapters().data ?? [];
  const lastReaderPath = useReaderPosition((s) => s.lastReaderPath);
  const showStats = useThemeSettings((s) => s.showStats);
  const card = state ? portionCard(state, chapters, lastReaderPath) : null;

  // Minutes have no fixed first ayah, and a read portion shows none: ask for nothing then.
  const firstKey = card?.kind === 'open' && state?.settings?.unit !== 'minutes' ? (state?.portion?.keys[0] ?? '') : '';
  // Just that ayah, a small answer kept on the phone, not its whole surah.
  const [chapter, ayah] = firstKey.split(':').map(Number);
  const translationId = useReaderSettings((s) => s.translationId);
  const firstAyah = useVerseRange(chapter || 0, ayah || 0, ayah || 0, translationId).data?.[0];
  const verse = firstKey ? firstAyah : undefined;

  if (!state || !card) return { kind: 'hidden' };
  if (card.kind === 'unset' || !state.settings) return { kind: 'unset' };

  const { amount, unit } = state.settings;
  if (card.kind === 'done') {
    const days = state.streak.current;
    return {
      kind: 'done',
      read: copy.portionReadToday(Math.max(state.today.amountDone, 0), unit),
      streak: showStats && days > 0 ? copy.streakDays(days) : null,
      detail: card.detail,
      path: card.path,
    };
  }

  const words = verse?.words?.filter((w) => w.charType === 'word').length ?? 0;
  const arabic = verse && words > 0 && words <= HERO_ARABIC_MAX_WORDS ? verse.textUthmani : null;
  return { ...card, amount: `${amount} ${copy.unitLabel(amount, unit)}`, arabic };
}
