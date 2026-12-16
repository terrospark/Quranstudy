import { router } from '../../navigation/router';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { AccessibleTextInput as TextInput } from '../../ui/AccessibleTextInput';
import Animated, { FadeIn, FadeInRight } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GOAL_LABELS, LEVEL_LABELS, useCreateProfile, type Goal, type Level } from '../../api/family';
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

/** Each goal as the learner would say it, with a quiet glyph. */
const GOAL_CARDS: { goal: Goal; glyph: string; title: string; line: string }[] = [
  { goal: 'daily_reading', glyph: '☾', title: 'Read every day', line: 'A small Daily Portion, kept up gently' },
  { goal: 'understand', glyph: '✦', title: 'Understand it', line: 'Words, meanings and tafsir as I read' },
  { goal: 'memorize', glyph: '❁', title: 'Memorise it', line: 'Build my hifz, ayah by ayah' },
  { goal: 'learn_to_read', glyph: 'ب', title: 'Learn to read', line: 'Start with the letters, at my pace' },
];

type Step = 'name' | 'goal' | 'begin';

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '')).toUpperCase();
}

/**
 * Shown once, after the first sign-in, when the server has no Account or Learner yet. One gentle
 * question per screen: a name, what brings them to the Quran, then a preview of their Learner card.
 * A parent setting up only for a child skips the goal and goes on to add the child.
 */
export function CreateProfileForm() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const { reduceMotion } = useA11y();
  const audience = useWelcome((s) => s.audience);
  const welcomeLevel = useWelcome((s) => s.level);
  const create = useCreateProfile();
  const parentOnly = audience === 'child';
  const steps: Step[] = parentOnly ? ['name', 'begin'] : ['name', 'goal', 'begin'];
  const level: Level = welcomeLevel ? LEVEL_FROM_WELCOME[welcomeLevel] : 'cannot_read';

  const [step, setStep] = useState<Step>('name');
  const [name, setName] = useState('');
  const [goal, setGoal] = useState<Goal>('daily_reading');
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
      setError('Please confirm you are 18 or older. Younger learners join through a parent.');
      return;
    }
    setError(null);
    inFlight.current = true;
    try {
      const learnerId = await create.mutateAsync({ role: parentOnly ? 'parent' : 'learner', name: trimmed, level, goal });
      void haptics.complete();
      router.replace('/today');
      if (parentOnly) router.push('/family/add');
      // Offer the Daily Portion straight away; closing the sheet skips it (Today then offers it).
      else if (learnerId) router.push({ pathname: '/family/daily-goal', params: { id: learnerId } });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create your profile. Please try again.');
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
              accessibilityLabel="Back"
              testID="create-profile-back"
              onPress={() => go(steps[index - 1]!)}
              hitSlop={12}
            >
              <Text style={{ fontFamily: 'Inter-Medium', fontSize: 16, color: j.accent }}>‹ Back</Text>
            </Pressable>
          ) : null}
          <View
            style={{ flex: 1, flexDirection: 'row', justifyContent: 'flex-end', gap: 6 }}
            accessibilityLabel={`Step ${index + 1} of ${steps.length}`}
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
              <Text style={{ fontFamily: 'Inter-Medium', fontSize: 15, color: j.goldText }}>Assalamu alaykum</Text>
              <Text accessibilityRole="header" style={{ fontFamily: 'Fraunces-SemiBold', fontSize: 30, color: j.ink }}>
                What should we call you?
              </Text>
              <Text style={{ fontFamily: 'Inter-Regular', fontSize: 16, color: j.soft }}>
                Your name or kunya. Only you and your family see it.
              </Text>
              <TextInput
                accessibilityLabel="Your name"
                placeholder="e.g. Aisha, Abu Yusuf"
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

          {step === 'goal' ? (
            <>
              <Text accessibilityRole="header" style={{ fontFamily: 'Fraunces-SemiBold', fontSize: 30, color: j.ink }}>
                What brings you to the Quran, {trimmed.split(/\s+/)[0]}?
              </Text>
              <Text style={{ fontFamily: 'Inter-Regular', fontSize: 16, color: j.soft }}>
                Pick one to start. You can change it any time.
              </Text>
              <View style={{ gap: 12 }} accessibilityRole="radiogroup">
                {GOAL_CARDS.map((c) => {
                  const on = c.goal === goal;
                  return (
                    <Pressable
                      key={c.goal}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={`${c.title}. ${c.line}`}
                      testID={`create-profile-goal-${c.goal}`}
                      onPress={() => {
                        void haptics.select();
                        setGoal(c.goal);
                      }}
                      style={({ pressed }) => ({
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 14,
                        padding: 16,
                        borderRadius: 20,
                        borderWidth: on ? 2 : 1,
                        borderColor: on ? j.gold : j.outline,
                        backgroundColor: on ? j.goldFaint : j.card,
                        transform: [{ scale: pressed && !reduceMotion ? 0.98 : 1 }],
                      })}
                    >
                      <View
                        style={{
                          width: 46,
                          height: 46,
                          borderRadius: 23,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: on ? j.gold : j.surface,
                        }}
                      >
                        <Text style={{ fontSize: 22, color: on ? j.buttonInk : j.goldText }}>{c.glyph}</Text>
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={{ fontFamily: 'Inter-SemiBold', fontSize: 17, color: j.ink }}>{c.title}</Text>
                        <Text style={{ fontFamily: 'Inter-Regular', fontSize: 14, color: j.soft }}>{c.line}</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}

          {step === 'begin' ? (
            <>
              <Text accessibilityRole="header" style={{ fontFamily: 'Fraunces-SemiBold', fontSize: 30, color: j.ink }}>
                {parentOnly ? 'Your parent account' : 'Your journey begins'}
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
                    {parentOnly ? 'Parent' : `${LEVEL_LABELS[level]} · ${GOAL_LABELS[goal]}`}
                  </Text>
                  <Text style={{ fontFamily: 'Inter-Regular', fontSize: 13, color: j.muted }}>
                    From {formatGregorian(today)} · {formatHijri(today)}
                  </Text>
                </View>
              </View>
              <Text style={{ fontFamily: 'Inter-Regular', fontSize: 15, color: j.soft }}>
                {parentOnly
                  ? 'Next, add your child. Their progress stays private to your family.'
                  : 'No points, no leaderboards: your progress is between you and Allah. May He make it easy for you.'}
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
                <Text style={{ flex: 1, fontFamily: 'Inter-Regular', fontSize: 16, color: j.ink }}>I am 18 or older</Text>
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
            accessibilityLabel={parentOnly ? 'Continue' : 'Begin'}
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
              {busy ? 'Setting up…' : parentOnly ? 'Continue' : 'Bismillah, begin'}
            </Text>
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next"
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
            <Text style={{ fontFamily: 'Inter-SemiBold', fontSize: 17, color: j.buttonInk }}>Next</Text>
          </Pressable>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
