import { familyText } from './familyText';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import Svg, { Path } from 'react-native-svg';
import { LEVEL_LABELS, type Level } from '../../api/family';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { Icon } from '../../ui/icons';
import { MAX_FONT_SCALE } from '../../theme/type';

const STAGES = Object.keys(LEVEL_LABELS) as Level[];
const RIVER_H = 92;
const RIVER = 'M 0 52 C 50 30, 100 74, 160 50 C 220 26, 270 70, 318 46';

interface Props {
  /** The learner's initial, shown on the current stone. */
  initial: string;
  level: Level;
  disabled?: boolean;
  onPick: (level: Level) => void;
}

/**
 * The five path stages as stepping stones across a river: done stones are filled with
 * a check, the current one is larger and carries the initial, later ones are dashed.
 */
export function JourneyStones({ initial, level, disabled, onPick }: Props) {
  const j = useJariya();
  const at = STAGES.indexOf(level);
  return (
    <View style={styles.row}>
      <Svg
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        width="100%"
        height={RIVER_H}
        viewBox="0 0 318 92"
        preserveAspectRatio="none"
        style={styles.river}
      >
        <Path d={RIVER} stroke={withAlpha(j.accent, 0.22)} strokeWidth={26} fill="none" strokeLinecap="round" />
      </Svg>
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
            style={styles.cell}
          >
            <View style={styles.stoneArea}>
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
            {/* Five narrow columns: allow stage names to wrap as Dynamic Type grows. */}
            <Text
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              numberOfLines={2}
              style={[
                styles.label,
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
  cell: { flex: 1, alignItems: 'center', gap: 4, paddingHorizontal: 2 },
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
