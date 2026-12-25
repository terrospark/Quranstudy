import { StyleSheet, View } from 'react-native';
import type { DailyPortionDay } from '../../api/family';
import { weekdayShortName } from '../../i18n/calendar';
import { currentLanguage } from '../../i18n/store';
import { withAlpha } from '../../theme/contrast';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { Dome } from './Gloss';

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
  /** Ink of the card the circles sit on; a done day is filled with it. */
  ink: string;
  /** The card colour, used for the check inside a done day. */
  fill: string;
  label: (done: number, open: boolean) => string;
}

/** The week on the portion hero: one circle per day, a check on the days read, the weekday under each. */
export function WeekCircles({ days, ink, fill, label }: Props) {
  const kinds = days.map((d, i) => kindOf(d, i === days.length - 1));
  const done = kinds.filter((k) => k === 'done').length;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label(done, kinds[kinds.length - 1] === 'open')} style={styles.row}>
      {days.map((day, i) => {
        const kind = kinds[i];
        return (
          <View key={day.date} style={styles.day}>
            <View
              testID={`week-day-${kind}`}
              style={[
                styles.circle,
                kind === 'done'
                  ? { backgroundColor: ink }
                  : { borderWidth: kind === 'open' ? 2 : 1.5, borderColor: kind === 'open' ? ink : withAlpha(ink, 0.45) },
              ]}
            >
              {kind === 'done' ? <Dome size={30} /> : null}
              {kind === 'done' ? <Icon name="check" color={fill} size={16} /> : null}
            </View>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1} style={[styles.label, { color: ink }]}>
              {weekdayLabel(day.date)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  day: { flex: 1, alignItems: 'center', gap: 4, minWidth: 0 },
  circle: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: 'Inter-Regular', fontSize: 12, opacity: 0.9 },
});
