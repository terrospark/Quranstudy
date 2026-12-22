import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { familyText } from './familyText';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import Svg, { Path } from 'react-native-svg';
import { LEVEL_LABELS, type Level } from '../../api/family';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { Icon } from '../../ui/icons';
import { space, text } from '../../theme/scale';
import { MAX_FONT_SCALE } from '../../theme/type';

const STAGES = Object.keys(LEVEL_LABELS) as Level[];
const RIVER_H = 92;
const RIVER = 'M 0 52 C 50 30, 100 74, 160 50 C 220 26, 270 70, 318 46';

/** About the widest a letter of a stage name draws at 12 pt, so a word can be measured before it wraps. */
const LETTER = 7;
const longestWord = (label: string) => Math.max(...label.split(' ').map((word) => word.length));

/** Whether five columns can hold every stage name without breaking inside a word. */
export function stonesFitAcross(width: number, fontScale: number, labels: readonly string[]): boolean {
  const letters = labels.reduce((sum, label) => sum + longestWord(label), 0);
  return letters * LETTER * Math.min(fontScale, MAX_FONT_SCALE) + labels.length * 2 * space.hair <= width;
}

interface Props {
  /** The learner's initial, shown on the current stone. */
  initial: string;
  level: Level;
  disabled?: boolean;
  onPick: (level: Level) => void;
}

/**
 * The five path stages as stepping stones across a river: done stones are filled with
 * a check, the current one is larger and carries the initial, later ones are dashed. Each column is
 * as wide as its longest word needs; when the names cannot fit across, the stones run down instead.
 */
export function JourneyStones({ initial, level, disabled, onPick }: Props) {
  const j = useJariya();
  const at = STAGES.indexOf(level);
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const [measured, setMeasured] = useState<number | null>(null);
  const across = stonesFitAcross(measured ?? windowWidth - 2 * space.xl, fontScale, STAGES.map((stage) => LEVEL_LABELS[stage]));
  return (
    <View testID="journey-stones" onLayout={(e) => setMeasured(e.nativeEvent.layout.width)} style={across ? styles.row : styles.list}>
      {across ? <Svg
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        width="100%"
        height={RIVER_H}
        viewBox="0 0 318 92"
        preserveAspectRatio="none"
        style={styles.river}
      >
        <Path d={RIVER} stroke={withAlpha(j.accent, 0.22)} strokeWidth={26} fill="none" strokeLinecap="round" />
      </Svg> : null}
      {STAGES.map((stage, i) => {
        const state = i < at ? 'done' : i === at ? 'current stage' : 'later';
        const current = i === at;
        return (
          <Pressable
            key={stage}
            accessibilityRole="button"
            accessibilityLabel={LEVEL_LABELS[stage]}
            accessibilityValue={{ text: familyText(state === 'done' ? 'stageDone' : state === 'later' ? 'stageLater' : 'stageCurrent') }}
            accessibilityState={{ selected: current, disabled: !!disabled }}
            disabled={disabled}
            onPress={() => onPick(stage)}
            style={across ? [styles.cell, { flexGrow: longestWord(LEVEL_LABELS[stage]) }] : styles.line}
          >
            <View style={across ? styles.stoneArea : styles.stoneBeside}>
              <View
                testID={`stone-${stage}`}
                style={[
                  current ? styles.current : styles.stone,
                  state === 'done' && { backgroundColor: j.muted },
                  current && { borderColor: j.accent, backgroundColor: j.surface },
                  state === 'later' && styles.later,
                  state === 'later' && { borderColor: j.muted, backgroundColor: j.surface },
                ]}
              >
                {state === 'done' && <Icon name="check" color={j.bg} size={18} />}
                {current && (
                  <View style={[styles.core, { backgroundColor: j.accent }]}>
                    <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.initial, { color: j.bg }]}>
                      {initial}
                    </Text>
                  </View>
                )}
              </View>
            </View>
            <Text
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              numberOfLines={2}
              style={[
                across ? styles.label : styles.lineLabel,
                current
                  ? { color: j.accent, fontFamily: 'Inter-SemiBold' }
                  : { color: j.soft, fontFamily: 'Inter-Regular' },
              ]}
            >
              {LEVEL_LABELS[stage]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  river: { position: 'absolute', top: 0, left: 0 },
  cell: { flexBasis: 0, alignItems: 'center', gap: 4, paddingHorizontal: 2 },
  list: { gap: space.sm },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 58 },
  stoneBeside: { width: 58, alignItems: 'center' },
  lineLabel: { ...text.body, flex: 1 },
  stoneArea: { height: RIVER_H, alignItems: 'center', justifyContent: 'center' },
  stone: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  later: { borderWidth: 2, borderStyle: 'dashed' },
  current: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  core: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  initial: { fontFamily: 'Inter-SemiBold', fontSize: 17 },
  label: { textAlign: 'center', fontSize: 12 },
});
