import { StyleSheet, View } from 'react-native';
import { localDate } from '../../api/dates';
import type { DailyPortionDay } from '../../api/family';
import { copy } from '../../copy';
import { contrast } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';

const DAYS = 7;

/** A "YYYY-MM-DD" day at local noon, or now when the text is not a date. */
function dayOf(text: string): Date {
  const [y, m, d] = text.split('-').map(Number);
  const date = y && m && d ? new Date(y, m - 1, d, 12) : new Date();
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

/** This week, Monday to Sunday: which days were read. Days still to come are empty. */
export function weekOf(days: DailyPortionDay[] | undefined, today: string, todayDone: boolean) {
  const now = dayOf(today);
  const todayKey = localDate(now);
  const read = new Set((days ?? []).filter((d) => d.status === 'done').map((d) => d.date));
  if (todayDone) read.add(todayKey);
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  return Array.from({ length: DAYS }, (_, i) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + i);
    const key = localDate(day);
    return { key, weekday: day.getDay(), done: read.has(key), today: key === todayKey };
  });
}

type Props = { days: DailyPortionDay[] | undefined; today: string; todayDone: boolean; note: string };

/** The week card: a check circle and day name for each day, Monday first. */
export function DoneWeek({ days, today, todayDone, note }: Props) {
  const j = useJariya();
  const week = weekOf(days, today, todayDone);
  const check = contrast(j.ink, j.gold) >= contrast(j.bg, j.gold) ? j.ink : j.bg;
  return (
    <View style={[styles.card, { backgroundColor: j.surface, borderColor: j.outline }]}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
          {copy.statThisWeek}
        </Text>
        <Text style={[styles.note, { color: j.soft }]}>{note}</Text>
      </View>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={copy.weekDrops(week.filter((d) => d.done).length, DAYS, false)}
        style={styles.days}
      >
        {week.map((d) => (
          <View key={d.key} style={styles.day}>
            <View
              testID={d.done ? 'week-day-done' : 'week-day-empty'}
              style={[styles.dot, { backgroundColor: d.done ? j.gold : j.tintFill }]}
            >
              {d.done ? <Icon name="check" color={check} size={16} /> : null}
            </View>
            <Text
              numberOfLines={1}
              style={[styles.name, { color: d.today ? j.ink : j.soft, fontFamily: d.today ? 'Inter-SemiBold' : 'Inter-Regular' }]}
            >
              {copy.weekdayShort(d.weekday)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: 'stretch', padding: 16, borderRadius: 24, borderWidth: 1, gap: 12 },
  head: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 17, lineHeight: 22 },
  note: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  days: { flexDirection: 'row', gap: 6 },
  day: { flex: 1, minWidth: 0, alignItems: 'center', gap: 6 },
  dot: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 12, lineHeight: 15 },
});
