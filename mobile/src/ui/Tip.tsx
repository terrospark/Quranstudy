import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from './AccessibleText';
import { copy } from '../copy';
import { useJariya } from '../theme/theme';
import { type as font } from '../theme/type';
import { Icon } from './icons';
import { type TipId, useTips } from '../state/tips';
import { radius, space, text } from '../theme/scale';

/** One tip, or a short walk of several: the card then counts its steps and offers Next. */
const CONTENT: Record<TipId, () => string[]> = {
  reader: () => [copy.readerTip, copy.readerTip2, copy.readerTip3, copy.readerTip4],
  tafsir: () => [copy.tafsirTip],
  practice: () => [copy.practiceTip],
};

export function Tip({ id, hidden = false }: { id: TipId; hidden?: boolean }) {
  const j = useJariya();
  const seen = useTips((state) => state.seen.includes(id));
  const markSeen = useTips((state) => state.markSeen);
  const [step, setStep] = useState(0);
  if (seen || hidden) return null;
  const steps = CONTENT[id]();
  const last = step >= steps.length - 1;
  return (
    <View style={[styles.card, { backgroundColor: j.card, borderColor: j.cardBorder }]} testID={`tip-${id}`}>
      <Icon name="sparkle" color={j.goldText} size={18} />
      <View style={styles.body}>
        <Text style={[styles.text, { color: j.soft }]}>{steps[Math.min(step, steps.length - 1)]}</Text>
        {steps.length > 1 && (
          <View style={styles.stepRow}>
            <Text style={[styles.count, { color: j.muted }]}>{copy.tipStep(step + 1, steps.length)}</Text>
            {!last && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={copy.tipNext}
                hitSlop={10}
                onPress={(event) => { event.stopPropagation(); setStep(step + 1); }}
                style={styles.next}
                testID={`tip-${id}-next`}
              >
                <Text style={[styles.nextText, { color: j.accent }]}>{copy.tipNext}</Text>
              </Pressable>
            )}
          </View>
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.dismissTip}
        hitSlop={4}
        onPress={(event) => { event.stopPropagation(); markSeen(id); }}
        style={styles.close}
      >
        <Icon name="close" color={j.muted} size={16} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space.md, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.control, paddingHorizontal: space.lg, paddingVertical: 8 },
  body: { flex: 1, gap: 4 },
  text: { fontFamily: font.ui, ...text.subhead },
  stepRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 28 },
  count: { fontFamily: font.ui, fontSize: 12 },
  next: { minHeight: 28, justifyContent: 'center', paddingHorizontal: space.sm },
  nextText: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
