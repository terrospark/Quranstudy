import { router } from '../../navigation/router';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { AccessibleTextInput as TextInput } from '../../ui/AccessibleTextInput';
import Animated, { FadeIn, FadeInRight } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCreateProfile, type Level } from '../../api/family';
import { copy } from '../../copy';
import { goalFor } from '../onboarding/dayChoice';
import { haptics } from '../../haptics';
import { useWelcome, type ArabicLevel } from '../../state/welcome';
import { useJariya } from '../../theme/theme';
import { useA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { formatGregorian, formatHijri } from '../progress/hijri';

/** The first-open answer ("how well do you read Arabic?") seeds the reading level. */
const LEVEL_FROM_WELCOME: Record<ArabicLevel, Level> = {
  beginner: 'learning_letters',
  some: 'reads_slowly',
  fluent: 'reads_fluently',
};

type Step = 'name' | 'begin';

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '')).toUpperCase();
}

/**
 * Shown once, after the first sign-in, when the server has no Account or Learner yet. Two screens:
 * a name, then a preview of their Learner card with the 18+ confirmation. The goal is not asked here:
 * it comes from the Arabic level and the day chosen in the welcome. A parent setting up only for a
 * child goes on to add the child.
 */
export function CreateProfileForm() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const { reduceMotion } = useA11y();
  const audience = useWelcome((s) => s.audience);
  const welcomeLevel = useWelcome((s) => s.level);
  const welcomePreset = useWelcome((s) => s.preset);
  const create = useCreateProfile();
  const parentOnly = audience === 'child';
  const steps: Step[] = ['name', 'begin'];
  const level: Level = welcomeLevel ? LEVEL_FROM_WELCOME[welcomeLevel] : 'cannot_read';
  const goal = goalFor(welcomePreset, welcomeLevel);

  const [step, setStep] = useState<Step>('name');
  const [name, setName] = useState('');
  const [adult, setAdult] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const trimmed = name.trim();
  const index = steps.indexOf(step);
  const go = (to: Step) => {
    void haptics.select();
    setError(null);
    setStep(to);
  };
  const next = () => go(steps[index + 1]!);

  const onBegin = async () => {
    if (inFlight.current) return;
    if (!adult) {
      setError(copy.createProfileAdultError);
      return;
    }
    setError(null);
    inFlight.current = true;
    try {
      await create.mutateAsync({ role: parentOnly ? 'parent' : 'learner', name: trimmed, level, goal });
      void haptics.complete();
      router.replace('/today');
      // The day chosen in the welcome is saved when Today opens (usePendingPortion).
      if (parentOnly) router.push('/family/add');
    } catch (e) {
      setError(e instanceof Error ? e.message : copy.createProfileFailed);
    } finally {
      inFlight.current = false;
    }
  };

  const enter = reduceMotion ? FadeIn.duration(1) : FadeInRight.duration(320);
  const busy = create.isPending;
  const today = new Date();

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: j.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        testID="create-profile"
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: 24,
          paddingTop: insets.top + 20,
          paddingBottom: insets.bottom + 24,
          gap: 24,
        }}
        keyboardShouldPersistTaps="handled"
      >
        {/* Top row: back, and one dot per step. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }}>
          {index > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.readerBack}
              testID="create-profile-back"
              onPress={() => go(steps[index - 1]!)}
              hitSlop={12}
            >
              <Text style={{ fontFamily: 'Inter-Medium', fontSize: 16, color: j.accent }}>‹ {copy.readerBack}</Text>
            </Pressable>
          ) : null}
          <View
            style={{ flex: 1, flexDirection: 'row', justifyContent: 'flex-end', gap: 6 }}
            accessibilityLabel={copy.createProfileStep(index + 1, steps.length)}
          >
            {steps.map((s, i) => (
              <View
                key={s}
                style={{
                  width: i === index ? 22 : 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: i <= index ? j.gold : j.outline,
                }}
              />
            ))}
          </View>
        </View>

        <Animated.View key={step} entering={enter} style={{ flex: 1, gap: 20 }}>
          {step === 'name' ? (
            <>
              <Text style={{ fontFamily: 'Inter-Medium', fontSize: 15, color: j.goldText }}>{copy.createProfileHello}</Text>
              <Text accessibilityRole="header" style={{ fontFamily: 'Fraunces-SemiBold', fontSize: 30, color: j.ink }}>
                {copy.createProfileNameTitle}
              </Text>
              <Text style={{ fontFamily: 'Inter-Regular', fontSize: 16, color: j.soft }}>
                {copy.createProfileNameBody}
              </Text>
              <TextInput
                accessibilityLabel={copy.createProfileNameLabel}
                placeholder={copy.createProfileNamePlaceholder}
                placeholderTextColor={j.muted}
                maxLength={30}
                autoFocus
                autoCapitalize="words"
                autoComplete="given-name"
                returnKeyType="next"
                value={name}
                onChangeText={(t) => {
                  setName(t);
                  setError(null);
                }}
                onSubmitEditing={() => (trimmed ? next() : undefined)}
                style={{
                  minHeight: 60,
                  borderWidth: 1.5,
                  borderRadius: 18,
                  paddingHorizontal: 18,
                  fontFamily: 'Fraunces-SemiBold',
                  fontSize: 22,
                  color: j.ink,
                  borderColor: trimmed ? j.gold : j.outline,
                  backgroundColor: j.surface,
                }}
              />
            </>
          ) : null}

          {step === 'begin' ? (
            <>
              <Text accessibilityRole="header" style={{ fontFamily: 'Fraunces-SemiBold', fontSize: 30, color: j.ink }}>
                {parentOnly ? copy.createProfileTitleParent : copy.createProfileTitle}
              </Text>
              {/* A preview of the Learner card they will see on Progress. */}
              <View
                testID="create-profile-preview"
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 16,
                  padding: 20,
                  borderRadius: 24,
                  borderWidth: 1,
                  borderColor: j.gold,
                  backgroundColor: j.card,
                }}
              >
                <View
                  style={{
                    width: 64,
                    height: 64,
                    borderRadius: 32,
                    borderWidth: 2,
                    borderColor: j.gold,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: j.goldFaint,
                  }}
                >
                  <Text style={{ fontFamily: 'Fraunces-SemiBold', fontSize: 24, color: j.goldText }}>
                    {initials(trimmed)}
                  </Text>
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={{ fontFamily: 'Fraunces-SemiBold', fontSize: 22, color: j.ink }}>{trimmed}</Text>
                  <Text style={{ fontFamily: 'Inter-Medium', fontSize: 14, color: j.soft }}>
                    {parentOnly ? copy.createProfileParent : copy.createProfilePreview(level, goal)}
                  </Text>
                  <Text style={{ fontFamily: 'Inter-Regular', fontSize: 13, color: j.muted }}>
                    {copy.learnerSince(formatGregorian(today), formatHijri(today))}
                  </Text>
                </View>
              </View>
              <Text style={{ fontFamily: 'Inter-Regular', fontSize: 15, color: j.soft }}>
                {parentOnly ? copy.createProfileBodyParent : copy.createProfileBody}
              </Text>

              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: adult }}
                testID="create-profile-adult"
                onPress={() => {
                  void haptics.select();
                  setError(null);
                  setAdult((a) => !a);
                }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}
              >
                <View
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: 8,
                    borderWidth: 1.5,
                    borderColor: adult ? j.gold : j.outline,
                    backgroundColor: adult ? j.gold : 'transparent',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {adult ? <Text style={{ color: j.buttonInk, fontFamily: 'Inter-SemiBold', fontSize: 15 }}>✓</Text> : null}
                </View>
                <Text style={{ flex: 1, fontFamily: 'Inter-Regular', fontSize: 16, color: j.ink }}>{copy.createProfileAdult}</Text>
              </Pressable>
            </>
          ) : null}
        </Animated.View>

        {error ? (
          <Text accessibilityRole="alert" style={{ fontFamily: 'Inter-Regular', fontSize: 15, color: j.error }}>
            {error}
          </Text>
        ) : null}

        {step === 'begin' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={parentOnly ? copy.createProfileContinue : copy.createProfileBegin}
            testID="create-profile-save"
            accessibilityState={{ disabled: busy }}
            disabled={busy}
            onPress={() => void onBegin()}
            style={{
              minHeight: 56,
              borderRadius: 28,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: j.buttonFill,
              opacity: busy ? 0.6 : 1,
            }}
          >
            <Text style={{ fontFamily: 'Inter-SemiBold', fontSize: 17, color: j.buttonInk }}>
              {busy ? copy.createProfileBusy : parentOnly ? copy.createProfileContinue : copy.createProfileBegin}
            </Text>
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.createProfileNext}
            testID="create-profile-next"
            accessibilityState={{ disabled: !trimmed }}
            disabled={!trimmed}
            onPress={next}
            style={{
              minHeight: 56,
              borderRadius: 28,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: j.buttonFill,
              opacity: trimmed ? 1 : 0.4,
            }}
          >
            <Text style={{ fontFamily: 'Inter-SemiBold', fontSize: 17, color: j.buttonInk }}>{copy.createProfileNext}</Text>
          </Pressable>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
