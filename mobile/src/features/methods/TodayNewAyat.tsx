import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import { localDate } from '../../api/dates';
import { useChapters } from '../../api/queries';
import { copy } from '../../copy';
import { useLanguageCode } from '../../i18n/store';
import { Card } from '../../ui/primitives/Card';
import { Row } from '../../ui/primitives/Row';
import { inMvp } from '../mvp';
import { portionKey, useMethodProgress } from './methodProgress';
import { useTodaysPortion, useWeekdayPlan } from './weekdayPlanStore';

export const METHOD_ROUTE = '/memorize/method';
export const PLAN_ROUTE = '/memorize/plan';

/** One line of the "new ayat" block; a row without a route is only a statement. */
export interface NewAyatRow {
  key: string;
  title: string;
  subtitle?: string;
  route?: string;
}

/** A saved YYYY-MM-DD as a weekday and day in the learner's language, never the raw date. */
export function planDate(iso: string, locale: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, (m ?? 1) - 1, d ?? 1);
  if (Number.isNaN(date.getTime())) return iso;
  const options: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' };
  try {
    return new Intl.DateTimeFormat(locale, options).format(date);
  } catch {
    return new Intl.DateTimeFormat('en', options).format(date);
  }
}

/**
 * What the Memorize tab says about today's new ayat, as rows both tabs draw. Null when the
 * feature is off or there is no learner to plan for.
 */
export function useTodayNewAyat(learnerId: string | null): NewAyatRow[] | null {
  const on = inMvp('memorizationMethods');
  const locale = useLanguageCode();
  const chapters = useChapters();
  const entry = useWeekdayPlan((s) => (learnerId ? s.byLearner[learnerId] : undefined));
  const today = useTodaysPortion(learnerId);
  const saved = useMethodProgress((s) => (learnerId ? s.byLearner[learnerId] : undefined));
  if (!on || !learnerId) return null;

  const plan = { key: 'plan', title: copy.planTitle, route: PLAN_ROUTE };
  if (!entry || !today) {
    return [
      { key: 'learn', title: copy.methodsTitle, route: METHOD_ROUTE },
      { key: 'make', title: copy.planMake, route: PLAN_ROUTE },
    ];
  }
  if (entry.lastFinishedOn === localDate()) return [{ key: 'done', title: copy.methodDone }, plan];
  if (today.portion) {
    const keys = today.portion.verseKeys;
    const [chapter, from] = keys[0].split(':').map(Number);
    const to = Number(keys[keys.length - 1].split(':')[1]);
    const name = chapters.data?.find((c) => c.id === chapter)?.nameSimple ?? copy.surahNumber(chapter);
    const resuming =
      !!saved && saved.method === entry.plan.method && saved.portionKey === portionKey(keys) && (saved.step > 0 || saved.count > 0);
    const query = `chapter=${chapter}&from=${from}&to=${to}&method=${entry.plan.method}&portion=${today.portion.index}`;
    return [
      {
        key: 'portion',
        title: copy.planPortion(name, from, to),
        subtitle: resuming ? copy.methodResume : copy.planPortionsLeft(today.left),
        route: `${METHOD_ROUTE}?${query}`,
      },
      plan,
    ];
  }
  if (today.nextOn) {
    return [{ key: 'rest', title: copy.planRestDay, subtitle: copy.planNextOn(planDate(today.nextOn, locale)) }, plan];
  }
  return [{ key: 'finished', title: copy.planFinished }, { key: 'make', title: copy.planMake, route: PLAN_ROUTE }];
}

/** Today's new ayat as rows of the Memorize tab's card. */
export function TodayNewAyat({ learnerId }: { learnerId: string | null }) {
  const rows = useTodayNewAyat(learnerId);
  if (!rows) return null;
  return (
    <Card style={styles.rows}>
      {rows.map((r, i) => (
        <Row
          key={r.key}
          icon="book"
          label={r.title}
          subtitle={r.subtitle}
          onPress={r.route ? () => router.push(r.route as never) : undefined}
          last={i === rows.length - 1}
        />
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({ rows: { marginHorizontal: 20 } });
