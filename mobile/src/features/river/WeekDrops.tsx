import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { DailyPortionDay } from '../../api/family';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';

const W = 18;
const H = 22;
const DROP = 'M9 1.5 C9 1.5 2 9.8 2 14 A7 7 0 0 0 16 14 C16 9.8 9 1.5 9 1.5 Z';

type Kind = 'full' | 'rest' | 'missed' | 'open';

/** Today (the last day) is open until it is done; earlier days are done, a rest (grace) day, or missed. */
const kindOf = (d: DailyPortionDay, isToday: boolean): Kind =>
  d.status === 'done' ? 'full' : isToday ? 'open' : d.status === 'grace' ? 'rest' : 'missed';

/**
 * Days as water drops, oldest first: full for a day that flowed, outlined for a rest day,
 * dashed for today still open, faint for a missed day. Read out as one `label`.
 */
interface DropsProps {
  days: DailyPortionDay[];
  label: (done: number, open: boolean) => string;
  style?: StyleProp<ViewStyle>;
}

export function Drops({ days, label, style }: DropsProps) {
  const j = useJariya();
  const kinds = days.map((d, i) => kindOf(d, i === days.length - 1));
  const done = kinds.filter((k) => k === 'full').length;
  const open = kinds[kinds.length - 1] === 'open';
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label(done, open)} style={[styles.row, style]}>
      {kinds.map((k, i) => (
        <Svg key={days[i].date} testID={`drop-${k}`} width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          <Path
            d={DROP}
            fill={k === 'full' ? j.accent : 'none'}
            stroke={k === 'missed' ? j.outline : j.accent}
            strokeWidth={k === 'full' ? 0 : k === 'missed' ? 1.5 : 2}
            strokeDasharray={k === 'open' ? '3 3' : undefined}
          />
        </Svg>
      ))}
    </View>
  );
}

/** A week as water drops. */
export function WeekDrops({ days }: { days: DailyPortionDay[] }) {
  return <Drops days={days} label={(done, open) => copy.weekDrops(done, days.length, open)} />;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6, alignItems: 'center' },
});
