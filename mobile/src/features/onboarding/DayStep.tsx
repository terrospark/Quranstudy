import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { haptics } from '../../haptics';
import { router } from '../../navigation/router';
import { useJariya } from '../../theme/theme';
import { StepCard, SwitchRow } from './controls';
import type { DayPreset } from './dayChoice';
import { onboardingText as text } from './onboardingText';

/** What a card is called, and what it promises, in the app language. */
export const presetTitle = (preset: DayPreset) =>
  preset === 'read' ? text.dayRead : preset === 'memorize' ? text.dayMemorize : text.dayBoth;
export const presetLine = (preset: DayPreset) =>
  preset === 'read' ? text.dayReadLine : preset === 'memorize' ? text.dayMemorizeLine : text.dayBothLine;

const PRESETS: readonly DayPreset[] = ['read', 'memorize', 'both'];

interface Props {
  preset: DayPreset;
  onPreset: (preset: DayPreset) => void;
  adhkar: boolean;
  onAdhkar: (on: boolean) => void;
  /** An active Learner exists, so the full Daily Portion page can be opened. */
  signedIn: boolean;
  /** A new account with no Learner yet: neither the guest note nor the link to the full page fits. */
  bare?: boolean;
}

/** "What does your day look like?": three cards, one switch for adhkar. */
export function DayStep({ preset, onPreset, adhkar, onAdhkar, signedIn, bare }: Props) {
  const j = useJariya();
  return (
    <View style={styles.step}>
      <View accessibilityRole="radiogroup" style={styles.cards}>
        {PRESETS.map((p) => {
          const selected = p === preset;
          return (
            <Pressable
              key={p}
              testID={`welcome-day-${p}`}
              accessibilityRole="radio"
              accessibilityLabel={`${presetTitle(p)}, ${presetLine(p)}`}
              accessibilityState={{ selected }}
              onPress={() => {
                void haptics.tick();
                onPreset(p);
              }}
              style={({ pressed }) => [
                styles.card,
                { backgroundColor: j.card, borderColor: selected ? j.accent : j.outline, borderWidth: selected ? 2 : 1, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Text style={[styles.cardTitle, { color: j.ink }]}>{presetTitle(p)}</Text>
              <Text style={[styles.cardLine, { color: j.soft }]}>{presetLine(p)}</Text>
            </Pressable>
          );
        })}
      </View>
      <StepCard>
        <SwitchRow testID="welcome-day-adhkar" label={text.dayAdhkar} value={adhkar} onChange={onAdhkar} />
        <Text style={[styles.note, { color: j.muted }]}>{text.dayAdhkarHint}</Text>
      </StepCard>
      {bare ? null : signedIn ? (
        <Pressable testID="welcome-day-change" accessibilityRole="button" accessibilityLabel={text.dayChange} onPress={() => router.push('/family/daily-goal' as never)} style={styles.link}>
          <Text style={[styles.linkText, { color: j.accent }]}>{text.dayChange}</Text>
        </Pressable>
      ) : (
        <Text testID="welcome-day-guest" style={[styles.note, { color: j.muted }]}>{text.dayGuestNote}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  step: { gap: 14 },
  cards: { gap: 10 },
  card: { borderRadius: 18, paddingHorizontal: 18, paddingVertical: 16, gap: 4, minHeight: 64 },
  cardTitle: { fontFamily: 'Inter-SemiBold', fontSize: 17 },
  cardLine: { fontFamily: 'Inter-Regular', fontSize: 14 },
  note: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  link: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  linkText: { fontFamily: 'Inter-Regular', fontSize: 15 },
});
