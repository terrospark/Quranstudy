import { useSampleAyat } from '../src/features/reader/useSampleAyat';
import { router } from '../src/navigation/router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccessibleText as Text } from '../src/ui/AccessibleText';
import { EightPointStar } from '../src/features/grammar/EightPointStar';
import { copy } from '../src/copy';
import { haptics } from '../src/haptics';
import { inMvp } from '../src/features/mvp';
import { firstStep } from '../src/features/welcome/firstStep';
import { LookStep, sizePercent } from '../src/features/onboarding/LookStep';
import { PortionStep, portionLabel } from '../src/features/onboarding/PortionStep';
import { onboardingText as text } from '../src/features/onboarding/onboardingText';
import { PORTION_DEFAULT, usePortionChoice, type PortionChoice } from '../src/features/onboarding/portionChoice';
import { APPEARANCES, FAMILIES } from '../src/features/settings/options';
import { useActiveLearnerId } from '../src/api/queries';
import { useSetDailyPortion } from '../src/api/family';
import { useThemeSettings } from '../src/theme/settings';
import { useReaderSettings } from '../src/features/reader/readerSettings';
import { useSignedIn } from '../src/state/auth';
import { useWelcome, type ArabicLevel, type Audience } from '../src/state/welcome';
import { useJariya } from '../src/theme/theme';
import { notOnThisPlatform } from '../src/platform/webPolicy';

/** Read at render time so the labels follow the app language. */
const audiences = (): { id: Audience; label: string; hint: string }[] => [
  { id: 'me', label: copy.welcomeAudienceMe, hint: copy.welcomeAudienceMeHint },
  { id: 'child', label: copy.welcomeAudienceChild, hint: copy.welcomeAudienceChildHint },
  { id: 'both', label: copy.welcomeAudienceBoth, hint: copy.welcomeAudienceBothHint },
];

/** Three samples, from letters on their own to a whole ayah, so people choose by what they can read. The ayah words come from the reader's verses. */
const levels = (some: string, fluent: string): { id: ArabicLevel; sample: string; label: string; hint: string }[] => [
  { id: 'beginner', sample: 'ب  س  م', label: copy.welcomeLevelBeginner, hint: copy.welcomeLevelBeginnerHint },
  { id: 'some', sample: some, label: copy.welcomeLevelSome, hint: copy.welcomeLevelSomeHint },
  { id: 'fluent', sample: fluent, label: copy.welcomeLevelFluent, hint: copy.welcomeLevelFluentHint },
];

type Step = 'who' | 'level' | 'look' | 'portion' | 'start';

/**
 * The first thing a new install sees: who is this for, how well do they read Arabic, and one
 * clear first step. Skippable at every point; answering never needs an account.
 */
export default function Welcome() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const sample = useSampleAyat();
  const signedIn = useSignedIn();
  // Family setup is left out of the MVP: without it the app is for the person holding it.
  const askWho = inMvp('family');
  const [step, setStep] = useState<Step>(askWho ? 'who' : 'level');
  const [audience, setAudience] = useState<Audience | null>(null);
  const [level, setLevel] = useState<ArabicLevel | null>(null);
  const [portion, setPortion] = useState<PortionChoice>(PORTION_DEFAULT);
  // Only a portion the person confirmed is kept; skipping past the step sets nothing.
  const [portionChosen, setPortionChosen] = useState(false);
  const learnerId = useActiveLearnerId();
  const savePortion = useSetDailyPortion(learnerId);
  const family = useThemeSettings((s) => s.family);
  const appearance = useThemeSettings((s) => s.appearance);
  const fontScale = useReaderSettings((s) => s.fontScale);

  const finish = (href: string, layout?: 'mushaf' | 'wordByWord') => {
    if (audience) useWelcome.getState().complete(audience, level);
    else useWelcome.getState().skip();
    if (layout) useReaderSettings.getState().setLayout(layout);
    router.replace('/today');
    if (href !== '/today') router.push(href as never);
  };
  const skip = () => finish('/today');

  const pickAudience = (a: Audience) => {
    void haptics.tick();
    setAudience(a);
    // A parent setting up only for a child has no Arabic level of their own to ask about.
    setStep(a === 'child' ? 'start' : 'level');
  };
  const pickLevel = (l: ArabicLevel) => {
    void haptics.tick();
    if (!askWho) setAudience('me');
    setLevel(l);
    // Someone still learning the letters needs to see how each word sounds from the first page.
    // Set here, not at the end, so what they switch on or off in the next steps is what stays.
    if (l === 'beginner') useReaderSettings.getState().setShowTransliteration(true);
    setStep('look');
  };
  const confirmPortion = () => {
    void haptics.tick();
    setPortionChosen(true);
    if (learnerId) {
      // A Daily Portion lives on the account. A failed save leaves the choice waiting on this phone.
      savePortion.mutate(
        { unit: portion.unit, amount: portion.amount, reminderTime: null, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC' },
        { onError: () => usePortionChoice.getState().setPending(portion) },
      );
    } else {
      usePortionChoice.getState().setPending(portion);
    }
    setStep('start');
  };
  const recap: [string, string][] = [
    [text.recapLook, text.recapLookValue(
      FAMILIES.find((f) => f.value === family)?.label ?? '',
      APPEARANCES.find((a) => a.value === appearance)?.label ?? '',
    )],
    [text.lookArabicSize, text.lookSizeValue(sizePercent(fontScale))],
    ...(portionChosen ? [[text.rowPortion, portionLabel(portion)] as [string, string]] : []),
  ];
  const docked = step === 'look' || step === 'portion';

  const plan = audience ? firstStep(audience, level) : null;
  const goPrimary = () => {
    if (!plan) return;
    if (plan.needsAccount && !signedIn) {
      finish('/today');
      router.push('/sign-in');
      return;
    }
    finish(plan.href, plan.layout);
  };

  return (
    <View style={[styles.root, { backgroundColor: j.bg, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.starWrap}>
          <EightPointStar size={32} color={j.gold} />
        </View>
        {step === 'who' && (
          <>
            <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
              {copy.welcomeWhoTitle}
            </Text>
            <Text style={[styles.subtitle, { color: j.soft }]}>{copy.welcomeWhoBody}</Text>
            {audiences().map((a) => (
              <Choice key={a.id} label={a.label} hint={a.hint} onPress={() => pickAudience(a.id)} />
            ))}
          </>
        )}
        {step === 'who' && !notOnThisPlatform('childSignIn') && (
          <Pressable accessibilityRole="button" accessibilityLabel={copy.welcomeChildJoin} onPress={() => router.push('/child-join')} style={styles.link}>
            <Text style={[styles.linkText, { color: j.accent }]}>{copy.welcomeChildJoin}</Text>
          </Pressable>
        )}
        {step === 'level' && (
          <>
            <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
              {copy.welcomeLevelTitle}
            </Text>
            <Text style={[styles.subtitle, { color: j.soft }]}>
              {audience === 'both' ? copy.welcomeLevelBodyBoth : copy.welcomeLevelBody}
            </Text>
            {levels(sample.words(1, 2), sample.ayah(2)).map((l) => (
              <Choice key={l.id} label={l.label} hint={l.hint} sample={l.sample} onPress={() => pickLevel(l.id)} />
            ))}
            {askWho && (
              <Pressable accessibilityRole="button" onPress={() => setStep('who')} style={styles.link}>
                <Text style={[styles.linkText, { color: j.accent }]}>{copy.readerBack}</Text>
              </Pressable>
            )}
          </>
        )}
        {step === 'look' && (
          <>
            <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
              {text.lookTitle}
            </Text>
            <Text style={[styles.subtitle, { color: j.soft }]}>{text.lookBody}</Text>
            <LookStep />
          </>
        )}
        {step === 'portion' && (
          <>
            <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
              {text.portionTitle}
            </Text>
            <Text style={[styles.subtitle, { color: j.soft }]}>{text.portionBody}</Text>
            <PortionStep value={portion} onChange={setPortion} guest={!learnerId} />
          </>
        )}
        {step === 'start' && plan && (
          <>
            <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
              {plan.title}
            </Text>
            <Text style={[styles.subtitle, { color: j.soft }]}>{plan.body}</Text>
            {audience !== 'child' && (
              <View testID="welcome-recap" style={[styles.recap, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
                {recap.map(([k, v]) => (
                  <View key={k} accessible accessibilityLabel={`${k}, ${v}`} style={styles.recapRow}>
                    <Text style={[styles.recapKey, { color: j.muted }]}>{k}</Text>
                    <Text style={[styles.recapValue, { color: j.ink }]}>{v}</Text>
                  </View>
                ))}
              </View>
            )}
            <Pressable accessibilityRole="button" accessibilityLabel={plan.cta} onPress={goPrimary} style={[styles.primary, { backgroundColor: j.buttonFill }]}>
              <Text style={[styles.primaryText, { color: j.buttonInk }]}>{plan.cta}</Text>
            </Pressable>
            {plan.secondary && (
              <Pressable accessibilityRole="button" onPress={() => finish(plan.secondary!.href)} style={styles.link}>
                <Text style={[styles.linkText, { color: j.accent }]}>{plan.secondary.label}</Text>
              </Pressable>
            )}
            <Pressable accessibilityRole="button" accessibilityLabel={copy.readerBack} onPress={() => setStep(audience === 'child' ? 'who' : 'portion')} style={styles.link}>
              <Text style={[styles.linkText, { color: j.soft }]}>{copy.readerBack}</Text>
            </Pressable>
          </>
        )}
      </ScrollView>
      {docked && (
        <View style={styles.dock}>
          <Pressable
            testID="welcome-continue"
            accessibilityRole="button"
            accessibilityLabel={text.next}
            onPress={step === 'look' ? () => { void haptics.tick(); setStep('portion'); } : confirmPortion}
            style={[styles.primary, styles.dockPrimary, { backgroundColor: j.buttonFill }]}
          >
            <Text style={[styles.primaryText, { color: j.buttonInk }]}>{text.next}</Text>
          </Pressable>
          <Pressable
            testID="welcome-back"
            accessibilityRole="button"
            accessibilityLabel={copy.readerBack}
            onPress={() => setStep(step === 'look' ? 'level' : 'look')}
            style={styles.link}
          >
            <Text style={[styles.linkText, { color: j.accent }]}>{copy.readerBack}</Text>
          </Pressable>
        </View>
      )}
      {step !== 'start' && (
        <Pressable accessibilityRole="button" accessibilityLabel={copy.welcomeSkip} onPress={skip} style={styles.link}>
          <Text style={[styles.linkText, { color: j.soft }]}>{copy.welcomeSkip}</Text>
        </Pressable>
      )}
    </View>
  );
}

function Choice({ label, hint, sample, onPress }: { label: string; hint: string; sample?: string; onPress: () => void }) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => [styles.choice, { backgroundColor: j.card, borderColor: j.outline, opacity: pressed ? 0.7 : 1 }]}
    >
      {sample ? (
        <Text allowFontScaling={false} style={[styles.sample, { color: j.ink }]}>
          {sample}
        </Text>
      ) : null}
      <Text style={[styles.choiceLabel, { color: j.ink }]}>{label}</Text>
      <Text style={[styles.choiceHint, { color: j.soft }]}>{hint}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 24 },
  content: { gap: 14, paddingBottom: 16, flexGrow: 1, justifyContent: 'center' },
  starWrap: { alignItems: 'center', marginBottom: 4 },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 32, lineHeight: 38 },
  subtitle: { fontFamily: 'CrimsonPro-Regular', fontSize: 18, lineHeight: 25, marginBottom: 6 },
  choice: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 18, paddingVertical: 16, gap: 4, minHeight: 64 },
  sample: { fontFamily: 'UthmanicHafs', fontSize: 28, lineHeight: 52, textAlign: 'center', writingDirection: 'rtl' },
  choiceLabel: { fontFamily: 'Inter-SemiBold', fontSize: 17 },
  choiceHint: { fontFamily: 'Inter-Regular', fontSize: 14 },
  primary: { minHeight: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  primaryText: { fontFamily: 'Inter-SemiBold', fontSize: 17 },
  dock: { paddingTop: 8 },
  dockPrimary: { marginTop: 0 },
  recap: { borderRadius: 22, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 4 },
  recapRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  recapKey: { fontFamily: 'Inter-Regular', fontSize: 15 },
  recapValue: { fontFamily: 'Inter-SemiBold', fontSize: 15, flexShrink: 1, textAlign: 'right' },
  link: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  linkText: { fontFamily: 'Inter-Regular', fontSize: 15 },
});
