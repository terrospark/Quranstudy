import { familyText } from './familyText';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import Svg, { Path } from 'react-native-svg';
import { LEVEL_LABELS, type Level } from '../../api/family';
import { t } from '../../i18n/store';
import type { AgeBand } from '../../api/types';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';

const ageLabel = (band: AgeBand) => t(`ageBand.${band}`);

export const initialOf = (name: string) => (Array.from(name.trim())[0] ?? '?').toUpperCase();

interface Props {
  name: string;
  ageBand: AgeBand;
  level: Level;
  onEdit: () => void;
}

/** The avatar ringed in the accent, the name, "Under 13 · Reading slowly", and an edit button. */
export function ProfileHeader({ name, ageBand, level, onEdit }: Props) {
  const j = useJariya();
  return (
    <View style={styles.row}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.avatar, { borderColor: j.accent, backgroundColor: withAlpha(j.accent, 0.14) }]}
      >
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.initial, { color: j.ink }]}>
          {initialOf(name)}
        </Text>
      </View>
      <View style={styles.text}>
        <Text accessibilityRole="header" style={[styles.name, { color: j.ink }]}>
          {name}
        </Text>
        <Text style={[styles.sub, { color: j.soft }]}>{`${ageLabel(ageBand)} · ${LEVEL_LABELS[level]}`}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={familyText('editName')}
        onPress={onEdit}
        style={[styles.edit, { borderColor: j.outline, backgroundColor: j.surface }]}
      >
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
          <Path d="M4 20h4L19 9l-4-4L4 16z" stroke={j.ink} strokeWidth={1.8} strokeLinejoin="round" />
        </Svg>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 64, height: 64, borderRadius: 32, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  initial: { fontFamily: 'Fraunces-SemiBold', fontSize: 26 },
  text: { flex: 1, gap: 2 },
  name: { fontFamily: 'Fraunces-SemiBold', fontSize: 28 },
  sub: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  edit: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
