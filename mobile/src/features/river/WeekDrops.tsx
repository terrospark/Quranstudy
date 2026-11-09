import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { WirdDay } from '../../api/family';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';

const W = 18;
const H = 22;
const DROP = 'M9 1.5 C9 1.5 2 9.8 2 14 A7 7 0 0 0 16 14 C16 9.8 9 1.5 9 1.5 Z';

type Kind = 'full' | 'rest' | 'missed' | 'open';

/** Today (the last day) is open until it is done; earlier days are done, a rest (grace) day, or missed. */
const kindOf = (d: WirdDay, isToday: boolean): Kind =>
  d.status === 'done' ? 'full' : isToday ? 'open' : d.status === 'grace' ? 'rest' : 'missed';

/** A week as water drops: full for a day that flowed, outlined for a rest day, dashed for today still open. */
export function WeekDrops({ days }: { days: WirdDay[] }) {
  const j = useJariya();
  const kinds = days.map((d, i) => kindOf(d, i === days.length - 1));
  const done = kinds.filter((k) => k === 'full').length;
  const open = kinds[kinds.length - 1] === 'open';
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={copy.weekDrops(done, days.length, open)}
      style={styles.row}
    >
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

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6, alignItems: 'center' },
});
