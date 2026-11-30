import { Fragment } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import type { KhatmahRingColors } from './KhatmahRingSvg';
import { BEADS_HEIGHT, LINE_HEIGHT, STRAND_WIDTH, THREAD_PATH, beads, segments } from './khatmahStrand';
import { isJuzComplete } from './quranIndex';

interface Props {
  juz: readonly number[];
  variant: 'beads' | 'line';
  colors: KhatmahRingColors;
  label: string;
}

/**
 * The khatmah as a strand: 30 juz beads on a thread (a finished juz is a gold bead, a juz under way
 * fills from its centre) or one thin segmented line. Juz 1 is at the right, as the mushaf reads.
 */
export function KhatmahStrand({ juz, variant, colors, label }: Props) {
  const height = variant === 'beads' ? BEADS_HEIGHT : LINE_HEIGHT;
  return (
    <View
      testID={`khatmah-${variant}`}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      style={{ width: '100%', aspectRatio: STRAND_WIDTH / height }}
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${STRAND_WIDTH} ${height}`}>
        <Defs>
          <LinearGradient id="strandGold" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.gold} />
            <Stop offset="1" stopColor={colors.goldDeep} />
          </LinearGradient>
        </Defs>
        {variant === 'beads' ? <Beads juz={juz} colors={colors} /> : <Line juz={juz} colors={colors} />}
      </Svg>
    </View>
  );
}

function Beads({ juz, colors }: { juz: readonly number[]; colors: KhatmahRingColors }) {
  return (
    <>
      <Path d={THREAD_PATH} stroke={colors.muted} strokeOpacity={0.45} strokeWidth={0.8} fill="none" />
      {beads(juz).map((b, i) => {
        const done = isJuzComplete(b.v);
        return (
          <Fragment key={i}>
            <Circle
              testID={done ? 'khatmah-bead-done' : undefined}
              cx={b.x}
              cy={b.y}
              r={b.r}
              fill={done ? 'url(#strandGold)' : colors.track}
              stroke={done ? colors.goldDeep : b.marker ? colors.muted : 'none'}
              strokeOpacity={done ? 0.7 : 0.5}
              strokeWidth={0.7}
            />
            {!done && b.v > 0.002 ? <Circle cx={b.x} cy={b.y} r={Math.max(1.1, b.r * Math.sqrt(b.v))} fill={colors.gold} /> : null}
            {done ? <Circle cx={b.x - b.r * 0.35} cy={b.y - b.r * 0.35} r={b.r * 0.28} fill="#FFFFFF" fillOpacity={0.55} /> : null}
          </Fragment>
        );
      })}
    </>
  );
}

function Line({ juz, colors }: { juz: readonly number[]; colors: KhatmahRingColors }) {
  const y = (LINE_HEIGHT - 6) / 2;
  return (
    <>
      {segments(juz).map((s, i) => (
        <Fragment key={i}>
          <Rect x={s.x} y={y} width={s.width} height={6} rx={3} fill={colors.track} />
          {s.v > 0.002 ? (
            <Rect
              testID={isJuzComplete(s.v) ? 'khatmah-segment-done' : undefined}
              x={s.fillX}
              y={y}
              width={s.fillWidth}
              height={6}
              rx={3}
              fill="url(#strandGold)"
            />
          ) : null}
        </Fragment>
      ))}
    </>
  );
}
