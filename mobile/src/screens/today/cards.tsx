import { I18nManager, View } from 'react-native';
import { MushafAyah } from '../../features/teacher/MushafAyah';
import { Circle, HStack, Image, RNHostView, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import { accessibilityHidden, foregroundStyle, frame, glassEffect, strokeBorder } from '@expo/ui/swift-ui/modifiers';
import { copy } from '../../copy';
import { EightPointStar, HisnTitleAr, PrayerGuard } from '../../features/adhkar/AdhkarCard';
import { HisnDial } from '../../features/adhkar/HisnDial';
import { PortalGlyph, beadString } from '../../features/adhkar/ornament';
import { useAdhkarCard, useAdhkarCardAt, type AdhkarCardState } from '../../features/adhkar/useAdhkarCard';
import { localDay } from '../../state/adhkar';
import type { DailyPortionState } from '../../api/types';
import { adhkarStepWanted, useAdhkarStep, useAdhkarStepAt, type AdhkarStepModel } from '../../features/today/useAdhkarStep';
import { useLockRequiresAdhkar } from '../../features/today/useLockRequiresAdhkar';
import { RootLettersBox, useRootOfTheDayLine } from '../../features/roots/RootOfTheDayCard';
import { useRootOfTheDayCard } from '../../features/roots/useRootOfTheDayCard';
import { reflectionText } from '../../features/today/todayText';
import { useReflectionText } from '../../features/today/useReflectionText';
import { useJariya } from '../../theme/theme';
import { blend, withAlpha } from '../../theme/contrast';
import { useLiquidGlass } from '../../ui/native/liquidGlass';
import { useCardFinish } from '../../ui/primitives/finish';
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
 * Ḥiṣn al-Muslim as the board's compact row, the same words as the RN card: the star and the Arabic
 * name (drawn in RN, in Ruqʿah with room for its tall line and swashes), the English name, the line, the portal, and
 * a string of beads under them. A tap opens the suggested part; the portal (or a long press on the
 * row) opens the whole book.
 */
export function AdhkarSwift() {
  return (
    <PrayerGuard key={localDay(new Date())} fallback={<AdhkarBookSwift />}>
      <AdhkarLiveSwift />
    </PrayerGuard>
  );
}

function AdhkarLiveSwift() {
  return <AdhkarRowSwift card={useAdhkarCard()} />;
}

function AdhkarBookSwift() {
  return <AdhkarRowSwift card={useAdhkarCardAt(null, new Date())} />;
}

function AdhkarRowSwift({ card }: { card: AdhkarCardState }) {
  const j = useJariya();
  const finish = useCardFinish();
  const liquid = useLiquidGlass();
  return (
    <SwiftCard
      compact
      backdrop={
        finish ? (
          <RNHostView>
            <HisnDial rtl={I18nManager.isRTL} />
          </RNHostView>
        ) : undefined
      }
    >
      <HStack spacing={8} alignment="center">
        <HStack
          testID="adhkar-card"
          spacing={14}
          alignment="center"
          modifiers={[frame({ maxWidth: Infinity, minHeight: 44, alignment: 'leading' }), ...tappable(card.a11yLabel, card.open, card.holdBook)]}
        >
          <RNHostView matchContents>
            <EightPointStar />
          </RNHostView>
          <VStack alignment="leading" spacing={0}>
            <HStack spacing={8} alignment="center">
              <RNHostView matchContents>
                <HisnTitleAr text={card.titleAr} />
              </RNHostView>
              {card.ar ? null : <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>{card.title}</Text>}
            </HStack>
            <HStack spacing={6} alignment="center">
              {card.done ? <Image systemName="checkmark.circle" size={14} color={j.accent} /> : null}
              <Text modifiers={[swiftFont('display', 16, card.line), foregroundStyle(j.ink)]}>{card.line}</Text>
            </HStack>
          </VStack>
        </HStack>
        {/* The portal: its own button beside the row. The glyph is drawn in RN and takes no touches, so the tap is the circle's. */}
        <ZStack testID="adhkar-portal" modifiers={[frame({ width: 44, height: 44 }), ...tappable(copy.adhkar.openChapters, card.openChapters)]}>
          {/* On iOS 26 the disc is the system's own glass; elsewhere a tint, as before. */}
          <Circle
            modifiers={[
              frame({ width: 38, height: 38 }),
              ...(liquid
                ? [foregroundStyle('#00000000'), glassEffect({ glass: { variant: 'regular', interactive: true, tint: withAlpha(j.gold, 0.22) }, shape: 'circle' })]
                : [foregroundStyle(j.goldFaint)]),
            ]}
          />
          <RNHostView matchContents>
            <View pointerEvents="none">
              <PortalGlyph color={j.goldText} />
            </View>
          </RNHostView>
        </ZStack>
      </HStack>
      {card.beads ? <BeadsSwift total={card.beads.total} done={card.beads.done} /> : null}
    </SwiftCard>
  );
}

/** The card's string of beads in SwiftUI: the same count and fill as the RN `BeadString`. */
function BeadsSwift({ total, done }: { total: number; done: number }) {
  const j = useJariya();
  const { beads, filled } = beadString(total, done);
  const glossy = useCardFinish() !== null;
  // A polished bead: light from the top left. The colour is the RN bead's, which reads on every card.
  const on = glossy
    ? foregroundStyle({ type: 'radialGradient', colors: [blend(withAlpha('#FFFFFF', 0.6), j.goldText), j.goldText], center: { x: 0.35, y: 0.3 }, startRadius: 0, endRadius: 3.5 })
    : foregroundStyle(j.goldText);
  if (beads === 0) return null;
  return (
    <HStack testID="adhkar-beads" spacing={0} alignment="center" modifiers={[frame({ maxWidth: Infinity }), frame({ height: 6 }), accessibilityHidden(true)]}>
      {Array.from({ length: beads }, (_, i) => [
        // No least gap: 24 beads must fit the narrowest phone.
        i > 0 ? <Spacer key={`gap-${i}`} minLength={0} /> : null,
        <Circle
          key={i}
          testID={i < filled ? 'adhkar-bead-on' : 'adhkar-bead'}
          modifiers={[
            frame({ width: 6, height: 6 }),
            i < filled ? on : foregroundStyle(j.card),
            strokeBorder({ content: i < filled ? j.goldText : j.outline, style: { lineWidth: 1 }, shape: 'circle' }),
          ]}
        />,
      ])}
    </HStack>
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
