import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { router } from '../../navigation/router';
import { useIsChildDevice } from '../../state/childDevice';
import { useWelcome } from '../../state/welcome';
import { useJariya } from '../../theme/theme';
import { Card } from '../../ui/primitives/Card';
import { CardLabel, StepCard, SwitchRow } from '../onboarding/controls';
import { LookStep } from '../onboarding/LookStep';
import { onboardingText } from '../onboarding/onboardingText';
import { useReaderSettings } from '../reader/readerSettings';
import { showMakeItYours } from './makeItYours';
import { makeItYoursText as text } from './todayText';

/**
 * One time, after a new Learner's first finished day (a guest sees it at once): the look (theme, light or dark, Arabic size)
 * and what the reader shows, which the sign-up no longer asks. Done closes it for good.
 */
export function MakeItYoursCard({ dayCompleted, hasLearner = true }: { dayCompleted: boolean; hasLearner?: boolean }) {
  const j = useJariya();
  const fresh = useWelcome((s) => s.fresh);
  const lookDismissed = useWelcome((s) => s.lookDismissed);
  const isChild = useIsChildDevice();
  const showTranslation = useReaderSettings((s) => s.showTranslation);
  // The reader shows one line under each word: its meaning, how it sounds, or nothing.
  const showWordMeanings = useReaderSettings((s) => s.showWordMeanings);
  const showTransliteration = useReaderSettings((s) => s.showTransliteration);
  if (!showMakeItYours({ fresh, lookDismissed, isChild, dayCompleted, hasLearner })) return null;

  const reader = useReaderSettings.getState();
  return (
    <Card testID="make-it-yours" style={styles.card}>
      <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{text.title}</Text>
      <Text style={[styles.body, { color: j.soft }]}>{text.body}</Text>

      <LookStep />

      <StepCard>
        <CardLabel>{onboardingText.whileYouRead}</CardLabel>
        <SwitchRow
          testID="make-it-yours-translation"
          label={copy.readerTranslation}
          value={showTranslation}
          onChange={(on) => reader.setShowTranslation(on)}
        />
        <SwitchRow
          testID="make-it-yours-meanings"
          label={copy.readerWordMeanings}
          value={showWordMeanings}
          onChange={(on) => reader.setWordLine(on ? 'meaning' : 'arabic')}
        />
        <SwitchRow
          testID="make-it-yours-translit"
          label={copy.wordLineTranslit}
          value={showTransliteration}
          onChange={(on) => reader.setWordLine(on ? 'translit' : 'arabic')}
        />
      </StepCard>

      <View style={styles.actions}>
        <Pressable
          testID="make-it-yours-done"
          accessibilityRole="button"
          accessibilityLabel={text.done}
          onPress={() => {
            void haptics.select();
            useWelcome.getState().dismissLook();
          }}
          style={[styles.primary, { backgroundColor: j.buttonFill }]}
        >
          <Text style={[styles.primaryText, { color: j.buttonInk }]}>{text.done}</Text>
        </Pressable>
        <Pressable
          testID="make-it-yours-more"
          accessibilityRole="link"
          accessibilityLabel={text.more}
          onPress={() => {
            void haptics.select();
            router.push('/customize');
          }}
          style={styles.secondary}
        >
          <Text style={[styles.secondaryText, { color: j.soft }]}>{text.more}</Text>
        </Pressable>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 14 },
  title: { fontFamily: 'Inter-SemiBold', fontSize: 18, lineHeight: 24 },
  body: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  primary: { minHeight: 44, paddingHorizontal: 22, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontFamily: 'Inter-SemiBold', fontSize: 15 },
  secondary: { minHeight: 44, paddingHorizontal: 8, justifyContent: 'center' },
  secondaryText: { fontFamily: 'Inter-Medium', fontSize: 14 },
});
