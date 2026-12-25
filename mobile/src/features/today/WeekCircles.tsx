import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { DailyPortionDay } from '../../api/family';
import { weekdayShortName } from '../../i18n/calendar';
import { currentLanguage } from '../../i18n/store';
import { withAlpha } from '../../theme/contrast';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { starPath } from './HeroBackdrop';

const MARK = 26;
const STAR = starPath(MARK / 2, MARK / 2, MARK / 2);
const TICK = 'M8.8,13.4l2.9,2.9l5.5,-6';

type Kind = 'done' | 'open' | 'rest' | 'missed';

function kindOf(day: DailyPortionDay, last: boolean): Kind {
  if (day.status === 'done') return 'done';
  if (last) return 'open';
  return day.status === 'grace' ? 'rest' : 'missed';
}

/** The short weekday of a 'YYYY-MM-DD' date, in the interface language, read in UTC so it never shifts. */
export function weekdayLabel(date: string, language: string = currentLanguage()): string {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return Number.isNaN(day) ? '' : weekdayShortName(day, language);
}

interface Props {
  days: DailyPortionDay[];
  /** The weekday names, and the ring of a day still open. */
  ink: string;
  /** The gold of a day that was read. */
  mark: string;
  /** The page behind, used for the check inside a day that was read. */
  page: string;
  label: (done: number, open: boolean) => string;
}

/** The week on the portion card: a gold star for each day read, a ring for today while it is open, a quiet dot for the rest. */
export function WeekCircles({ days, ink, mark, page, label }: Props) {
  const kinds = days.map((d, i) => kindOf(d, i === days.length - 1));
  const done = kinds.filter((k) => k === 'done').length;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label(done, kinds[kinds.length - 1] === 'open')} style={styles.row}>
      {days.map((day, i) => {
        const kind = kinds[i];
        return (
          <View key={day.date} style={styles.day}>
            <View testID={`week-day-${kind}`} style={styles.mark}>
              {kind === 'done' ? (
                <Svg width={MARK} height={MARK}>
                  <Path d={STAR} fill={mark} />
                  <Path d={TICK} fill="none" stroke={page} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
              ) : (
                <View style={kind === 'open' ? [styles.open, { borderColor: mark }] : [styles.dot, { backgroundColor: withAlpha(ink, 0.6) }]} />
              )}
            </View>
            <Text
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={[styles.label, i === days.length - 1 && styles.today, { color: ink }]}
            >
              {weekdayLabel(day.date)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { flex: 1, alignItems: 'center', gap: 3, minWidth: 0 },
  mark: { width: MARK, height: MARK, alignItems: 'center', justifyContent: 'center' },
  open: { width: 22, height: 22, borderRadius: 11, borderWidth: 2 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  label: { fontFamily: 'Inter-Regular', fontSize: 12 },
  today: { fontFamily: 'Inter-SemiBold' },
});
