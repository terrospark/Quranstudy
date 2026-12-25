import { View } from 'react-native';
import { MushafAyah } from '../../features/teacher/MushafAyah';
import { HStack, Image, RNHostView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { foregroundStyle, frame } from '@expo/ui/swift-ui/modifiers';
import { copy } from '../../copy';
import { AdhkarCard, PrayerGuard } from '../../features/adhkar/AdhkarCard';
import { localDay } from '../../state/adhkar';
import type { DailyPortionState } from '../../api/types';
import { adhkarStepWanted, useAdhkarStep, useAdhkarStepAt, type AdhkarStepModel } from '../../features/today/useAdhkarStep';
import { useLockRequiresAdhkar } from '../../features/today/useLockRequiresAdhkar';
import { RootLettersBox, useRootOfTheDayLine } from '../../features/roots/RootOfTheDayCard';
import { useRootOfTheDayCard } from '../../features/roots/useRootOfTheDayCard';
import { reflectionText } from '../../features/today/todayText';
import { useReflectionText } from '../../features/today/useReflectionText';
import { useJariya } from '../../theme/theme';
import { useColumns } from '../../ui/primitives/columns';
import { SwiftCard, SwiftError, swiftFont, tappable } from '../../ui/swift';

/** Root of the day as the board's compact row: the letters in a tint box, the label, the count, a chevron. */
export function RootOfTheDaySwift() {
  const j = useJariya();
  const card = useRootOfTheDayCard();
  const ready = card.status === 'ready';
  const line = useRootOfTheDayLine(ready ? card.letters : '', ready ? card.meaning : '');
  if (card.status === 'hidden') return null;
  return (
    <SwiftCard
      onPress={card.open}
      label={line && line !== card.meaning ? `${card.a11yLabel}, ${line}` : card.a11yLabel}
      testID="root-of-the-day"
    >
      <HStack spacing={14} alignment="center">
        <RNHostView matchContents>
          <RootLettersBox letters={card.letters} />
        </RNHostView>
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>{copy.rootOfTheDay}</Text>
          {line !== '' ? <Text modifiers={[swiftFont('display', 17, line), foregroundStyle(j.ink)]}>{line}</Text> : null}
        </VStack>
        <Spacer />
        <Image systemName="chevron.forward" size={15} color={j.muted} />
      </HStack>
    </SwiftCard>
  );
}

/**
 * Ḥiṣn al-Muslim: the RN card itself, hosted, so the cover is drawn once for every phone. The page
 * has the side margins, and the card is told its width: a hosted view is first laid out without one.
 */
export function AdhkarSwift() {
  const { column } = useColumns();
  return (
    <RNHostView matchContents={{ vertical: true }}>
      <AdhkarCard width={column} />
    </RNHostView>
  );
}

export function ReflectionSwift() {
  const j = useJariya();
  const reflection = useReflectionText();
  if (reflection.status === 'error') return <SwiftError error={reflection.error} onRetry={reflection.retry} />;
  // Today never shows a loading state: the card is left out until its ayahs are here.
  if (reflection.status === 'hidden' || reflection.status === 'empty') return null;
  const { passage, translation, credit } = reflection;
  return (
    <SwiftCard testID="reflection-card">
      <HStack spacing={8} alignment="center">
        <Text modifiers={[swiftFont('display', 18), foregroundStyle(j.ink)]}>{reflectionText.title}</Text>
        <Spacer />
        <Text modifiers={[swiftFont('uiSemiBold', 11), foregroundStyle(j.accent)]}>{reflectionText.tag}</Text>
      </HStack>
      {/* The host view clips at its edges; the padding keeps tall marks on the first line and tails on the last inside it. */}
      <RNHostView matchContents={{ vertical: true }}>
        <View style={{ paddingVertical: 6 }}>
          <MushafAyah verse={passage} size={26} asOne />
        </View>
      </RNHostView>
      {translation.length > 0 ? <Text modifiers={[swiftFont('reading', 18, translation), foregroundStyle(j.ink)]}>{`“${translation}”`}</Text> : null}
      <Text modifiers={[swiftFont('uiMedium', 12.5), foregroundStyle(j.muted)]}>{credit}</Text>
    </SwiftCard>
  );
}

/**
 * The morning or evening adhkar as part of the day, a Swift row under the portion hero (the same
 * model as the RN `AdhkarStep`). Drawn only when the Learner has added the adhkar to their day.
 */
export function AdhkarStepSwift({ state }: { state: DailyPortionState | undefined }) {
  const lock = useLockRequiresAdhkar();
  if (!adhkarStepWanted(state, lock)) return null;
  return (
    <PrayerGuard key={localDay(new Date())} fallback={<AdhkarStepPlainSwift state={state} lock={lock} />}>
      <AdhkarStepLiveSwift state={state} lock={lock} />
    </PrayerGuard>
  );
}

function AdhkarStepLiveSwift({ state, lock }: { state: DailyPortionState | undefined; lock: boolean }) {
  return <AdhkarStepRowSwift step={useAdhkarStep(state, lock)} />;
}

function AdhkarStepPlainSwift({ state, lock }: { state: DailyPortionState | undefined; lock: boolean }) {
  return <AdhkarStepRowSwift step={useAdhkarStepAt(state, null, new Date(), lock)} />;
}

function AdhkarStepRowSwift({ step }: { step: AdhkarStepModel | null }) {
  const j = useJariya();
  if (!step) return null;
  return (
    <SwiftCard compact>
      <HStack
        testID="adhkar-step"
        spacing={14}
        alignment="center"
        modifiers={[frame({ maxWidth: Infinity, minHeight: 44, alignment: 'leading' }), ...tappable(step.a11yLabel, step.open)]}
      >
        <Image systemName={step.done ? 'checkmark.circle' : step.slot === 'morning' ? 'sun.max' : 'moon.stars'} size={22} color={j.accent} />
        <VStack alignment="leading" spacing={0}>
          <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>{step.subtitle}</Text>
          <Text modifiers={[swiftFont('display', 16, step.title), foregroundStyle(j.ink)]}>{step.title}</Text>
        </VStack>
        <Spacer />
        <Image systemName="chevron.forward" size={15} color={j.muted} />
      </HStack>
    </SwiftCard>
  );
}
