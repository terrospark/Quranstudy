import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { LEVEL_LABELS, type Level } from '../../api/family';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';

const STAGES = Object.keys(LEVEL_LABELS) as Level[];

interface Props {
  name: string;
  level: Level;
  disabled?: boolean;
  error?: string | null;
  onMove: (level: Level) => void;
}

/** The five path stages, top to bottom. Tapping another one asks first. */
export function PathStepper({ name, level, disabled, error, onMove }: Props) {
  const j = useJariya();
  const ask = (stage: Level) => {
    if (stage === level || disabled) return;
    Alert.alert(`Move ${name} to ${LEVEL_LABELS[stage]}?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Move', onPress: () => onMove(stage) },
    ]);
  };
  return (
    <View style={styles.block}>
      <Text style={[styles.label, { color: j.soft }]}>Path</Text>
      {STAGES.map((stage, i) => {
        const current = stage === level;
        return (
          <Pressable
            key={stage}
            accessibilityRole="button"
            accessibilityLabel={LEVEL_LABELS[stage]}
            accessibilityState={{ selected: current, disabled: !!disabled }}
            disabled={disabled}
            onPress={() => ask(stage)}
            style={styles.row}
          >
            <View style={styles.rail}>
              <View
                style={[
                  styles.dot,
                  {
                    borderColor: current ? j.accent : j.outline,
                    backgroundColor: current ? j.accent : withAlpha(j.bg, 0),
                  },
                ]}
              />
              {i < STAGES.length - 1 && <View style={[styles.line, { backgroundColor: j.outline }]} />}
            </View>
            <Text
              maxFontSizeMultiplier={1.6}
              style={[styles.text, { color: current ? j.accent : j.ink, fontFamily: current ? 'Inter-SemiBold' : 'Inter-Regular' }]}
            >
              {LEVEL_LABELS[stage]}
            </Text>
          </Pressable>
        );
      })}
      {error && (
        <Text accessibilityRole="alert" style={[styles.error, { color: j.error }]}>
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 0 },
  label: { fontFamily: 'Inter-Medium', fontSize: 14, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'stretch', gap: 14, minHeight: 48 },
  rail: { width: 20, alignItems: 'center' },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, marginTop: 14 },
  line: { flex: 1, width: 2, marginTop: 2 },
  text: { flex: 1, fontSize: 16, lineHeight: 22, paddingVertical: 12 },
  error: { fontFamily: 'Inter-Regular', fontSize: 14, marginTop: 6 },
});
