import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccessibleText as Text } from '../src/ui/AccessibleText';
import { EightPointStar } from '../src/features/grammar/EightPointStar';
import { haptics } from '../src/haptics';
import { inMvp } from '../src/features/mvp';
import { firstStep } from '../src/features/welcome/firstStep';
import { useReaderSettings } from '../src/features/reader/readerSettings';
import { useSignedIn } from '../src/state/auth';
import { useWelcome, type ArabicLevel, type Audience } from '../src/state/welcome';
import { useJariya } from '../src/theme/theme';

const AUDIENCES: { id: Audience; label: string; hint: string }[] = [
  { id: 'me', label: 'Me', hint: 'I want to read and learn' },
  { id: 'child', label: 'My child', hint: 'I am setting this up for them' },
  { id: 'both', label: 'Both of us', hint: 'We will learn together' },
];

/** Three samples, from letters on their own to a whole ayah, so people choose by what they can read. */
const LEVELS: { id: ArabicLevel; sample: string; label: string; hint: string }[] = [
  { id: 'beginner', sample: 'ب  س  م', label: 'I am learning the letters', hint: 'Letters one at a time' },
  { id: 'some', sample: 'بِسْمِ ٱللَّهِ', label: 'I can read slowly', hint: 'With some help on longer words' },
  { id: 'fluent', sample: 'ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَـٰلَمِينَ', label: 'I read comfortably', hint: 'I just want the Mushaf' },
];

type Step = 'who' | 'level' | 'start';

/**
 * The first thing a new install sees: who is this for, how well do they read Arabic, and one
 * clear first step. Skippable at every point; answering never needs an account.
 */
export default function Welcome() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const signedIn = useSignedIn();
  // Family setup is left out of the MVP: without it the app is for the person holding it.
  const askWho = inMvp('family');
  const [step, setStep] = useState<Step>(askWho ? 'who' : 'level');
  const [audience, setAudience] = useState<Audience | null>(null);
  const [level, setLevel] = useState<ArabicLevel | null>(null);

  const finish = (href: string, layout?: 'mushaf' | 'wordByWord') => {
    if (audience) useWelcome.getState().complete(audience, level);
    else useWelcome.getState().skip();
    if (layout) useReaderSettings.getState().setLayout(layout);
    // Someone still learning the letters needs to see how each word sounds from the first page.
    if (level === 'beginner') useReaderSettings.getState().setShowTransliteration(true);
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
    setStep('start');
  };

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
              Who is this for?
            </Text>
            <Text style={[styles.subtitle, { color: j.soft }]}>We will set up the first steps to suit you. You can change this later.</Text>
            {AUDIENCES.map((a) => (
              <Choice key={a.id} label={a.label} hint={a.hint} onPress={() => pickAudience(a.id)} />
            ))}
          </>
        )}
        {step === 'who' && (
          <Pressable accessibilityRole="button" accessibilityLabel="My parent set this up for me" onPress={() => router.push('/child-join')} style={styles.link}>
            <Text style={[styles.linkText, { color: j.accent }]}>My parent set this up for me</Text>
          </Pressable>
        )}
        {step === 'level' && (
          <>
            <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
              How well do you read Arabic?
            </Text>
            <Text style={[styles.subtitle, { color: j.soft }]}>
              {audience === 'both' ? 'Choose the one that sounds most like you. Your child can have their own later.' : 'Choose the one that sounds most like you.'}
            </Text>
            {LEVELS.map((l) => (
              <Choice key={l.id} label={l.label} hint={l.hint} sample={l.sample} onPress={() => pickLevel(l.id)} />
            ))}
            {askWho && (
              <Pressable accessibilityRole="button" onPress={() => setStep('who')} style={styles.link}>
                <Text style={[styles.linkText, { color: j.accent }]}>Back</Text>
              </Pressable>
            )}
          </>
        )}
        {step === 'start' && plan && (
          <>
            <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
              {plan.title}
            </Text>
            <Text style={[styles.subtitle, { color: j.soft }]}>{plan.body}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={plan.cta} onPress={goPrimary} style={[styles.primary, { backgroundColor: j.buttonFill }]}>
              <Text style={[styles.primaryText, { color: j.buttonInk }]}>{plan.cta}</Text>
            </Pressable>
            {plan.secondary && (
              <Pressable accessibilityRole="button" onPress={() => finish(plan.secondary!.href)} style={styles.link}>
                <Text style={[styles.linkText, { color: j.accent }]}>{plan.secondary.label}</Text>
              </Pressable>
            )}
            <Pressable accessibilityRole="button" onPress={() => setStep(audience === 'child' ? 'who' : 'level')} style={styles.link}>
              <Text style={[styles.linkText, { color: j.soft }]}>Back</Text>
            </Pressable>
          </>
        )}
      </ScrollView>
      {step !== 'start' && (
        <Pressable accessibilityRole="button" accessibilityLabel="Skip for now" onPress={skip} style={styles.link}>
          <Text style={[styles.linkText, { color: j.soft }]}>Skip for now</Text>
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
  link: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  linkText: { fontFamily: 'Inter-Regular', fontSize: 15 },
});
