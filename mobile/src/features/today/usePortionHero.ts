import { useChapters } from '../../api/queries';
import type { DailyPortionState, DailyPortionUnit, PortionWay } from '../../api/types';
import { copy } from '../../copy';
import { t } from '../../i18n/store';
import { useReaderPosition } from '../../state/readerPosition';
import { useThemeSettings } from '../../theme/settings';
import { portionCard } from '../river/portionCard';
import { dayDone, doneByLabel, eitherPlan, wayCard } from '../portion/wayModel';
import type { HeroGo } from './heroGo';

/** What the portion hero on Today shows; both renderers draw from this. */
export type PortionHeroView =
  /** The portion is not on the phone yet: the hero is left out (Today never shows a loading state). */
  | { kind: 'hidden' }
  | { kind: 'unset' }
  | {
      kind: 'open';
      /** "5 ayat". */
      amount: string;
      title: string;
      detail: string | null;
      action: string;
      /** The reader path of a read portion; empty for a memorize portion. */
      path: string;
      done: number;
      goal: number;
      unit: DailyPortionUnit;
      way: PortionWay;
      /** "1 of 3 ayat memorized today": what the progress bar reads out. */
      progressLabel: string;
      go: HeroGo;
    }
  | {
      /** The Learner may finish by reading or by memorizing: both shown compactly, one main button. */
      kind: 'either';
      /** "Read 2 pages · or memorize 3 ayat". */
      summary: string;
      rows: { way: PortionWay; label: string; progress: string; fraction: number }[];
      action: string;
      go: HeroGo;
      /** A quiet "Choose how" link beside a main button that already continues one way. */
      chooser: boolean;
    }
  | {
      kind: 'done';
      /** "5 ayat read today". */
      read: string;
      /** "3 days flowing", or null when the learner has turned stats off. */
      streak: string | null;
      detail: string | null;
      path: string;
      /** "Done by memorizing"; null for a read-only portion, where it would say nothing new. */
      by: string | null;
      /** The main button's label: Keep reading, Continue memorizing, or Choose how. */
      action: string;
      go: HeroGo;
    };

const unitOf = (unit: 'ayahs' | 'pages' | null) => unit ?? 'ayahs';

/** Today's portion as the hero shows it. */
export function usePortionHero(state: DailyPortionState | undefined): PortionHeroView {
  const chapters = useChapters().data ?? [];
  const lastReaderPath = useReaderPosition((s) => s.lastReaderPath);
  const showStats = useThemeSettings((s) => s.showStats);
  const ways = state?.settings?.ways ?? 'read';
  const readOnly = ways === 'read';
  const card = state && readOnly ? portionCard(state, chapters, lastReaderPath) : null;

  if (!state) return { kind: 'hidden' };
  if (!state.settings) return { kind: 'unset' };
  const { amount, unit } = state.settings;
  const streak = () => (showStats && state.streak.current > 0 ? copy.streakDays(state.streak.current) : null);

  if (!readOnly) {
    const by = doneByLabel(state);
    if (dayDone(state)) {
      const way: PortionWay = state.today.completedBy ?? (ways === 'memorize' ? 'memorize' : 'read');
      const slice = wayCard(state, way, chapters);
      const read =
        way === 'memorize'
          ? copy.portionMemorizedToday(Math.max(state.today.memorizeDone, slice.done), 'ayahs')
          : copy.portionReadToday(Math.max(state.today.amountDone, 0), unit);
      const go: HeroGo = ways === 'either' ? { kind: 'choose' } : { kind: 'memorize' };
      return {
        kind: 'done',
        read,
        streak: streak(),
        detail: slice.range,
        path: way === 'read' ? (slice.path ?? '') : '',
        by,
        action: ways === 'either' ? copy.portionChooseHow : copy.continueMemorizing,
        go,
      };
    }
    if (ways === 'memorize') {
      const m = wayCard(state, 'memorize', chapters);
      const mAmount = state.settings.memorizeAmount ?? m.total;
      return {
        kind: 'open',
        amount: `${mAmount} ${copy.unitLabel(mAmount, unitOf(state.settings.memorizeUnit))}`,
        title: m.range ?? copy.portionWayMemorize,
        detail: null,
        action: m.action,
        path: '',
        done: m.done,
        goal: m.total,
        unit: 'ayahs',
        way: 'memorize',
        progressLabel: m.progress,
        go: { kind: 'memorize' },
      };
    }
    const read = wayCard(state, 'read', chapters);
    const memorize = wayCard(state, 'memorize', chapters);
    const plan = eitherPlan(state, chapters);
    const readAmount = `${amount} ${copy.unitLabel(amount, unit)}`;
    const memorizeAmount = state.settings.memorizeAmount ?? memorize.total;
    return {
      kind: 'either',
      summary: copy.portionHeroEither(readAmount, `${memorizeAmount} ${copy.unitLabel(memorizeAmount, unitOf(state.settings.memorizeUnit))}`),
      rows: [read, memorize].map((c) => ({
        way: c.way,
        label: c.way === 'read' ? copy.portionWayRead : copy.portionWayMemorize,
        progress: c.progress,
        fraction: c.fraction,
      })),
      action: plan.main.label,
      go: plan.main.kind === 'read' ? { kind: 'read', path: plan.main.path } : { kind: plan.main.kind },
      chooser: plan.quietChooser,
    };
  }

  if (!card) return { kind: 'hidden' };
  if (card.kind === 'unset') return { kind: 'unset' };
  if (card.kind === 'done') {
    return {
      kind: 'done',
      read: copy.portionReadToday(Math.max(state.today.amountDone, 0), unit),
      streak: streak(),
      detail: card.detail,
      path: card.path,
      by: null,
      action: copy.keepReading,
      go: { kind: 'read', path: card.path },
    };
  }
  return {
    ...card,
    amount: `${amount} ${copy.unitLabel(amount, unit)}`,
    way: 'read',
    progressLabel: t('todayScreen.portionReadProgress', { done: card.done, total: card.goal, unit: copy.unitLabel(card.goal, card.unit) }),
    go: { kind: 'read', path: card.path },
  };
}
