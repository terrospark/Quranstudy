import { memo, useCallback } from 'react';
import {
  HStack,
  Host,
  Image,
  LazyVStack,
  ScrollView,
  Spacer,
  Text,
  VStack,
} from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  background,
  bold,
  cornerRadius,
  foregroundStyle,
  frame,
  padding,
} from '@expo/ui/swift-ui/modifiers';
import { router } from 'expo-router';
import { useJariya } from '../../theme/theme';
import { SwiftButton, SwiftRNHostView, swiftFont, tappable } from '../../ui/swift';
import { haptics } from '../../haptics';
import { MiniMushafPage } from '../../features/onboarding/MiniMushafPage';
import {
  useOnboardingStore,
  type OnboardingTheme,
} from '../../features/onboarding/onboardingStore';

const SAMPLE_RECITERS = [
  { id: 7, name: 'Mishari Rashid Alafasy', style: 'Classic Murattal' },
  { id: 2, name: 'AbdulBaset AbdulSamad', style: 'Murattal' },
  { id: 4, name: 'Mahmoud Khalil Al-Husary', style: 'Master Teacher' },
  { id: 10, name: 'Muhammad Siddiq Al-Minshawi', style: 'Soulful & Reverent' },
];

const THEME_OPTIONS: { id: OnboardingTheme; name: string; tag: string }[] = [
  { id: 'madinahNight', name: 'Madinah Night', tag: 'Signature' },
  { id: 'limestone', name: 'Limestone', tag: 'Daylight' },
  { id: 'night', name: 'Night', tag: 'Neutral' },
];

export const OnboardingSwift = memo(function OnboardingSwift() {
  const j = useJariya();
  const step = useOnboardingStore((s) => s.step);
  const setStep = useOnboardingStore((s) => s.setStep);
  const goalType = useOnboardingStore((s) => s.goalType);
  const goalTarget = useOnboardingStore((s) => s.goalTarget);
  const setGoal = useOnboardingStore((s) => s.setGoal);
  const reciterId = useOnboardingStore((s) => s.reciterId);
  const setReciter = useOnboardingStore((s) => s.setReciter);
  const theme = useOnboardingStore((s) => s.theme);
  const setTheme = useOnboardingStore((s) => s.setTheme);
  const completeOnboarding = useOnboardingStore((s) => s.completeOnboarding);

  const handleFinish = useCallback(async () => {
    void haptics.success();
    await completeOnboarding();
    router.replace('/reader/1?page=1');
  }, [completeOnboarding]);

  const renderStep1 = () => (
    <VStack alignment="center" spacing={20} modifiers={[padding({ horizontal: 20, vertical: 32 })]}>
      <VStack alignment="center" spacing={6}>
        <Text modifiers={[swiftFont('uiSemiBold', 12), foregroundStyle(j.madinah)]}>
          STEP 1 OF 3
        </Text>
        <Text modifiers={[swiftFont('display', 28), bold(), foregroundStyle(j.ink)]}>
          Set Your Daily Goal
        </Text>
        <Text modifiers={[swiftFont('ui', 15), foregroundStyle(j.quiet)]}>
          Consistency over intensity. A modest daily habit outlasts ambitious sprints.
        </Text>
      </VStack>

      {/* Goal Display */}
      <VStack
        alignment="center"
        spacing={12}
        modifiers={[
          background(j.page),
          cornerRadius(24),
          padding({ all: 24 }),
          frame({ maxWidth: Infinity }),
        ]}
      >
        <Text modifiers={[swiftFont('display', 56), bold(), foregroundStyle(j.ink)]}>
          {String(goalTarget)}
        </Text>
        <Text modifiers={[swiftFont('uiMedium', 16), foregroundStyle(j.quiet)]}>
          {goalType === 'pages' ? (goalTarget === 1 ? 'page / day' : 'pages / day') : 'minutes / day'}
        </Text>

        <HStack spacing={24} alignment="center">
          <SwiftButton
            label="−"
            variant="outlined"
            fill={false}
            onPress={() => {
              void haptics.tick();
              setGoal(goalType, Math.max(1, goalTarget - 1));
            }}
          />
          <SwiftButton
            label="+"
            variant="outlined"
            fill={false}
            onPress={() => {
              void haptics.tick();
              setGoal(goalType, Math.min(50, goalTarget + 1));
            }}
          />
        </HStack>
      </VStack>

      <SwiftButton
        label="Continue to Reciter"
        variant="filled"
        onPress={() => {
          void haptics.select();
          setStep(2);
        }}
      />
    </VStack>
  );

  const renderStep2 = () => (
    <VStack alignment="center" spacing={20} modifiers={[padding({ horizontal: 20, vertical: 32 })]}>
      <VStack alignment="center" spacing={6}>
        <Text modifiers={[swiftFont('uiSemiBold', 12), foregroundStyle(j.madinah)]}>
          STEP 2 OF 3
        </Text>
        <Text modifiers={[swiftFont('display', 28), bold(), foregroundStyle(j.ink)]}>
          Choose Your Reciter
        </Text>
        <Text modifiers={[swiftFont('ui', 15), foregroundStyle(j.quiet)]}>
          Listen to the recitation that brings presence to your reading.
        </Text>
      </VStack>

      <LazyVStack alignment="leading" spacing={10} modifiers={[frame({ maxWidth: Infinity })]}>
        <LazyVStack.ForEach data={SAMPLE_RECITERS} keyExtractor={(r) => String(r.id)}>
          {({ item: r }) => {
            const selected = r.id === reciterId;
            return (
              <HStack
                spacing={12}
                alignment="center"
                modifiers={[
                  background(j.page),
                  cornerRadius(18),
                  padding({ all: 16 }),
                  ...tappable(r.name, () => {
                    void haptics.select();
                    setReciter(r.id);
                  }),
                  ...(selected ? [accessibilityAddTraits(['isSelected'])] : []),
                ]}
              >
                <VStack alignment="leading" spacing={2}>
                  <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>{r.name}</Text>
                  <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.quiet)]}>{r.style}</Text>
                </VStack>
                <Spacer />
                {selected ? <Image systemName="checkmark.circle.fill" size={20} color={j.madinah} /> : null}
              </HStack>
            );
          }}
        </LazyVStack.ForEach>
      </LazyVStack>

      <HStack spacing={12} alignment="center" modifiers={[frame({ maxWidth: Infinity })]}>
        <SwiftButton
          label="Back"
          variant="outlined"
          fill={false}
          onPress={() => {
            void haptics.select();
            setStep(1);
          }}
        />
        <SwiftButton
          label="Continue to Atmosphere"
          variant="filled"
          onPress={() => {
            void haptics.select();
            setStep(3);
          }}
        />
      </HStack>
    </VStack>
  );

  const renderStep3 = () => (
    <VStack alignment="center" spacing={20} modifiers={[padding({ horizontal: 20, vertical: 32 })]}>
      <VStack alignment="center" spacing={6}>
        <Text modifiers={[swiftFont('uiSemiBold', 12), foregroundStyle(j.madinah)]}>
          STEP 3 OF 3
        </Text>
        <Text modifiers={[swiftFont('display', 28), bold(), foregroundStyle(j.ink)]}>
          Choose Atmosphere
        </Text>
        <Text modifiers={[swiftFont('ui', 15), foregroundStyle(j.quiet)]}>
          Live preview of how your Mushaf appears in the hand.
        </Text>
      </VStack>

      {/* Embedded Real Miniature Mushaf Page */}
      <SwiftRNHostView>
        <MiniMushafPage theme={theme} />
      </SwiftRNHostView>

      {/* Theme Options */}
      <HStack spacing={10} alignment="center">
        {THEME_OPTIONS.map((t) => {
          const selected = theme === t.id;
          return (
            <SwiftButton
              key={t.id}
              label={`${t.name} (${t.tag})`}
              variant={selected ? 'filled' : 'outlined'}
              fill={false}
              onPress={() => {
                void haptics.select();
                setTheme(t.id);
              }}
            />
          );
        })}
      </HStack>

      {/* Final Action */}
      <HStack spacing={12} alignment="center" modifiers={[frame({ maxWidth: Infinity })]}>
        <SwiftButton
          label="Back"
          variant="outlined"
          fill={false}
          onPress={() => {
            void haptics.select();
            setStep(2);
          }}
        />
        <SwiftButton
          label="Begin Reading (Page 1)"
          variant="filled"
          onPress={handleFinish}
        />
      </HStack>
    </VStack>
  );

  return (
    <Host style={{ flex: 1, backgroundColor: j.bg }}>
      <ScrollView>
        {step === 1 && renderStep1()}
        {step === 2 && renderStep2()}
        {step === 3 && renderStep3()}
      </ScrollView>
    </Host>
  );
});

