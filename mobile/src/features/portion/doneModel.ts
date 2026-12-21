import type { Chapter, DailyPortionState, PortionWay } from '../../api/types';
import { copy } from '../../copy';
import { doneText } from '../session/doneText';
import { doneByLabel } from './wayModel';
import { sliceFor } from './ways';

export interface WaysDone {
  way: PortionWay;
  /** "3 ayat memorized today" / "4 ayat read today". */
  headline: string;
  /** "Al-Mulk, ayat 5 to 7" when the slice sits inside one surah. */
  range: string | null;
  /** One numbered mark per ayah done. */
  marks: number[];
  /** "Done by memorizing"; null when the server did not say. */
  by: string | null;
  /** The other way, when the Learner may finish by either: offered as an optional extra. */
  extra: { way: PortionWay; label: string } | null;
}

/** What /done says for a Daily Portion that is not read-only: which way finished the day, and the other as an extra. */
export function waysDone(state: DailyPortionState, chapters: Chapter[]): WaysDone | null {
  const settings = state.settings;
  if (!settings) return null;
  const way: PortionWay = state.today.completedBy ?? (settings.ways === 'memorize' ? 'memorize' : 'read');
  const slice = sliceFor(state, way);
  const doneCount = slice?.done.length ?? 0;
  const headline =
    way === 'memorize'
      ? copy.portionMemorizedToday(Math.max(state.today.memorizeDone, doneCount), 'ayahs')
      : copy.portionReadToday(settings.unit === 'ayahs' && slice ? doneCount : state.today.amountDone, settings.unit);
  let range: string | null = null;
  if (slice && slice.keys.length > 0) {
    const [fromC, fromV] = slice.from.split(':').map(Number);
    const [toC, toV] = slice.to.split(':').map(Number);
    const name = chapters.find((c) => c.id === fromC)?.nameSimple;
    if (name && fromC === toC && fromV && toV) range = doneText.range(name, fromV, toV);
  }
  const other: PortionWay = way === 'read' ? 'memorize' : 'read';
  return {
    way,
    headline,
    range,
    marks: (slice?.done ?? []).map((k) => Number(k.split(':')[1])).filter((n) => n > 0),
    by: doneByLabel(state),
    extra: settings.ways === 'either' ? { way: other, label: other === 'read' ? copy.portionExtraRead : copy.portionExtraMemorize } : null,
  };
}
