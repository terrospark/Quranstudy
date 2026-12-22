import { useSampleAyat } from '../src/features/reader/useSampleAyat';
import { router } from '../src/navigation/router';
import { useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccessibleText as Text } from '../src/ui/AccessibleText';
import { AR, arLine } from '../src/features/grammar/arabicFace';
import { EightPointStar } from '../src/features/grammar/EightPointStar';
import { MushafAyah } from '../src/features/teacher/MushafAyah';
import type { Verse } from '../src/api/types';
import { copy } from '../src/copy';
import { haptics } from '../src/haptics';
import { inMvp } from '../src/features/mvp';
import { firstStep } from '../src/features/welcome/firstStep';
import { DayStep, presetLine } from '../src/features/onboarding/DayStep';
import { dayChoiceFor, type DayPreset } from '../src/features/onboarding/dayChoice';
import { onboardingText as text } from '../src/features/onboarding/onboardingText';
import { usePortionChoice } from '../src/features/onboarding/portionChoice';
import { useActiveLearnerId } from '../src/api/queries';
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

/** Three samples, from letters on their own to a whole ayah, so people choose by what they can read. The ayah words come from the reader's verses; the loose letters are not Quran, so they wear the lesson face. */
const levels = (some?: Verse, fluent?: Verse): { id: ArabicLevel; sample: ReactNode; label: string; hint: string }[] => [
  { id: 'beginner', sample: <Letters />, label: copy.welcomeLevelBeginner, hint: copy.welcomeLevelBeginnerHint },
  { id: 'some', sample: <AyahSample verse={some && { ...some, words: some.words.slice(0, 2) }} />, label: copy.welcomeLevelSome, hint: copy.welcomeLevelSomeHint },
  { id: 'fluent', sample: <AyahSample verse={fluent} />, label: copy.welcomeLevelFluent, hint: copy.welcomeLevelFluentHint },
];

function Letters() {
  const j = useJariya();
  return (
    <Text allowFontScaling={false} style={[styles.letters, { color: j.ink }]}>
      {'ب  س  م'}
    </Text>
  );
}

/** Quran Foundation's words, or an empty line of the same height until they arrive. */
function AyahSample({ verse }: { verse?: Verse }) {
  return <View style={styles.sample}>{verse?.words.length ? <MushafAyah verse={verse} size={28} maxScale={1} /> : null}</View>;
}

type Step = 'who' | 'level' | 'day' | 'start';

/**
 * The first thing a new install sees: who is this for, how well do they read Arabic, what the
 * day looks like, and one clear first step. Skippable at every point; answering never needs an account.
 *
 * Opened with `?account=new` it is for a new account on a phone someone else used before: the same
 * questions, then the name form (/setup) in place of the first step, since the account exists already.
 */
export default function Welcome() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const sample = useSampleAyat();
  const signedIn = useSignedIn();
  const { account } = useLocalSearchParams<{ account?: string }>();
  const signingUp = account === 'new' && signedIn;
  // Family setup is left out of the MVP: without it the app is for the person holding it.
  const askWho = inMvp('family');
  const [step, setStep] = useState<Step>(askWho ? 'who' : 'level');
  const [audience, setAudience] = useState<Audience | null>(null);
  const [level, setLevel] = useState<ArabicLevel | null>(null);
  const [preset, setPreset] = useState<DayPreset>(() => useWelcome.getState().preset ?? 'read');
  const [adhkar, setAdhkar] = useState(false);
  // Only a day the person confirmed is kept; skipping past the step sets nothing.
  const [dayChosen, setDayChosen] = useState(false);
  const learnerId = useActiveLearnerId();

  const finish = (href: string, layout?: 'mushaf' | 'wordByWord') => {
    if (audience) useWelcome.getState().complete(audience, level);
    else useWelcome.getState().skip();
    if (layout) useReaderSettings.getState().setLayout(layout);
    router.replace('/today');
    if (href !== '/today') router.push(href as never);
  };
  /** A new account: the answers are kept and the name form comes next. */
  const toNameForm = (who: Audience | null) => {
    if (who) useWelcome.getState().complete(who, who === 'child' ? null : level);
    else useWelcome.getState().skip();
    router.replace('/setup');
  };
  const skip = () => {
    // A day confirmed earlier is not kept when the person skips the rest.
    usePortionChoice.getState().setPending(null);
    useWelcome.getState().setPreset(null);
    if (signingUp) toNameForm(null);
    else finish('/today');
  };

  const pickAudience = (a: Audience) => {
    void haptics.tick();
    setAudience(a);
    if (a === 'child') {
      // A day confirmed before going Back is not for the child.
      usePortionChoice.getState().setPending(null);
      useWelcome.getState().setPreset(null);
      setDayChosen(false);
    }
    // A parent setting up only for a child has no Arabic level of their own to ask about.
    if (a === 'child' && signingUp) toNameForm(a);
    else setStep(a === 'child' ? 'start' : 'level');
  };
  const pickLevel = (l: ArabicLevel) => {
    void haptics.tick();
    if (!askWho) setAudience('me');
    setLevel(l);
    // Someone still learning the letters needs to see how each word sounds from the first page.
    if (l === 'beginner') useReaderSettings.getState().setShowTransliteration(true);
    setStep('day');
  };
  const confirmDay = () => {
    void haptics.tick();
    setDayChosen(true);
    useWelcome.getState().setPreset(preset);
    // The choice waits here and is saved once: an account that already has settings keeps them (usePendingPortion).
    usePortionChoice.getState().setPending(dayChoiceFor(preset, adhkar));
    if (signingUp) toNameForm(audience);
    else setStep('start');
  };
  const recap: [string, string][] = dayChosen
    ? [[text.recapDay, presetLine(preset)], ...(adhkar ? [[text.recapAdhkar, text.recapAdhkarValue] as [string, string]] : [])]
    : [];
  const docked = step === 'day';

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
        {step === 'who' && !signingUp && !notOnThisPlatform('childSignIn') && (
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
            {levels(sample.verse(1), sample.verse(2)).map((l) => (
              <Choice key={l.id} label={l.label} hint={l.hint} sample={l.sample} onPress={() => pickLevel(l.id)} />
            ))}
            {askWho && (
              <Pressable accessibilityRole="button" onPress={() => setStep('who')} style={styles.link}>
                <Text style={[styles.linkText, { color: j.accent }]}>{copy.readerBack}</Text>
              </Pressable>
            )}
          </>
        )}
        {step === 'day' && (
          <>
            <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
              {text.dayTitle}
            </Text>
            <Text style={[styles.subtitle, { color: j.soft }]}>{text.dayBody}</Text>
            <DayStep preset={preset} onPreset={setPreset} adhkar={adhkar} onAdhkar={setAdhkar} signedIn={!!learnerId} bare={signingUp} />
          </>
        )}
        {step === 'start' && plan && (
          <>
            <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
              {plan.title}
            </Text>
            <Text style={[styles.subtitle, { color: j.soft }]}>{plan.body}</Text>
            {audience !== 'child' && recap.length > 0 && (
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
            <Pressable accessibilityRole="button" accessibilityLabel={copy.readerBack} onPress={() => setStep(audience === 'child' ? 'who' : 'day')} style={styles.link}>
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
            onPress={confirmDay}
            style={[styles.primary, styles.dockPrimary, { backgroundColor: j.buttonFill }]}
          >
            <Text style={[styles.primaryText, { color: j.buttonInk }]}>{text.next}</Text>
          </Pressable>
          <Pressable
            testID="welcome-back"
            accessibilityRole="button"
            accessibilityLabel={copy.readerBack}
            onPress={() => setStep('level')}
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

function Choice({ label, hint, sample, onPress }: { label: string; hint: string; sample?: ReactNode; onPress: () => void }) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => [styles.choice, { backgroundColor: j.card, borderColor: j.outline, opacity: pressed ? 0.7 : 1 }]}
    >
      {sample}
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
  sample: { minHeight: 57 },
  letters: { fontFamily: AR, fontSize: 26, lineHeight: arLine(26), textAlign: 'center', writingDirection: 'rtl' },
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
