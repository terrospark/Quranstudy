import { familyText } from './familyText';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { targetLabel, useTarget } from '../../api/hifz';
import { LEVEL_LABELS } from '../../api/family';
import { useChapters, useDailyPortion } from '../../api/queries';
import type { Learner } from '../../api/types';
import { useJariya } from '../../theme/theme';
import { Glass } from '../../ui/Glass';
import { copy } from '../../copy';
import { MAX_FONT_SCALE } from '../../theme/type';

interface Props {
  learner: Learner;
  active: boolean;
  onChoose: () => void;
  onOpen: () => void;
}

/** One profile: avatar initial, nickname, path stage, streak and the memorization target line. */
export function MemberCard({ learner, active, onChoose, onOpen }: Props) {
  const j = useJariya();
  const dailyPortion = useDailyPortion(learner.id);
  const target = useTarget(learner.id);
  const chapters = useChapters();

  const streak = dailyPortion.data?.streak?.current;
  const t = target.data?.target;
  const p = target.data?.progress;
  const targetLine =
    t && p ? `${targetLabel(t, chapters.data ?? [])} · ${copy.ofAyat(p.memorized, p.total)}` : null;
  const initial = learner.displayName.trim().charAt(0).toUpperCase() || '?';

  return (
    <View style={styles.pad}>
      <Glass style={styles.card}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={active ? familyText('memberActive', { name: learner.displayName }) : learner.displayName}
          accessibilityState={{ selected: active }}
          onPress={onChoose}
          style={styles.main}
        >
          <View style={[styles.avatar, { backgroundColor: j.surface, borderColor: active ? j.accent : j.outline }]}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.initial, { color: j.ink }]}>
              {initial}
            </Text>
          </View>
          <View style={styles.text}>
            <View style={styles.nameRow}>
              <Text style={[styles.name, { color: j.ink }]}>{learner.displayName}</Text>
              {active && (
                <Text accessibilityElementsHidden importantForAccessibility="no" style={[styles.check, { color: j.accent }]}>
                  ✓
                </Text>
              )}
            </View>
            <View style={[styles.chip, { borderColor: j.outline }]}>
              <Text style={[styles.chipText, { color: j.soft }]}>{LEVEL_LABELS[learner.level]}</Text>
            </View>
            {streak !== undefined && <Text style={[styles.detail, { color: j.soft }]}>{copy.streakDays(streak)}</Text>}
            {targetLine && <Text style={[styles.detail, { color: j.soft }]}>{targetLine}</Text>}
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={familyText('openName', { name: learner.displayName })}
          onPress={onOpen}
          hitSlop={8}
          style={styles.chevronHit}
        >
          <Text style={[styles.chevron, { color: j.accent }]}>›</Text>
        </Pressable>
      </Glass>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  card: { flexDirection: 'row', alignItems: 'center' },
  main: { flex: 1, flexDirection: 'row', gap: 14, padding: 16, alignItems: 'center' },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: { fontFamily: 'Fraunces-SemiBold', fontSize: 20 },
  text: { flex: 1, gap: 4 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { fontFamily: 'Inter-SemiBold', fontSize: 17, flexShrink: 1 },
  check: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  chip: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  chipText: { fontFamily: 'Inter-Medium', fontSize: 13 },
  detail: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  chevronHit: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  chevron: { fontFamily: 'Inter-SemiBold', fontSize: 28 },
});
