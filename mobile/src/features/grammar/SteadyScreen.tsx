import { useEffect, useRef, useState } from 'react';
import { stopSpeaking } from './speak';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Column } from '../../ui/primitives/Column';
import { DrillPage } from './ChapterPages';
import { PutPage } from './PutPage';
import { newVisit } from './shuffle';
import { RoundBack, leaveGrammar } from './grammarNav';
import { waypointById, waypointLabel } from './route';
import { useClimbs, useRoute, useRouteLearnerId } from './routeStore';
import { StarStage } from './StarStage';
import { dayOf, dueRungs, steadySet, type SteadyItem } from './steady';

/**
 * Steadying (ADR 0022): rungs climbed before come back after ever longer waits for a few mixed
 * questions. A rung holds when its questions were right at the first pick; otherwise it comes back
 * tomorrow. Nothing is scored, nothing is red, and it can be left at any point.
 */
export function SteadyScreen() {
  // Leaving stops the voice and lets go of the clips loaded for it.
  useEffect(() => () => stopSpeaking(true), []);
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const learnerId = useRouteLearnerId();
  const climbs = useClimbs(learnerId);
  const steadied = useRoute((s) => s.steadied);
  const [read, setRead] = useState(() => useRoute.persist.hasHydrated());
  useEffect(() => useRoute.persist.onFinishHydration(() => setRead(true)), []);
  // The set is fixed once, when the saved ladder has been read and the Learner is known, so
  // steadying a rung does not reshuffle the questions and a cold start does not show "nothing".
  const [visit] = useState(newVisit);
  const [set, setSet] = useState<readonly SteadyItem[] | null>(null);
  if (set === null && read && learnerId) setSet(dueItems(climbs, visit));
  const questions = set ?? NO_QUESTIONS;
  const waiting = set === null && (!read || learnerId !== null);
  const [at, setAt] = useState(0);
  const missed = useRef(new Set<string>());
  const [held, setHeld] = useState<number | null>(null);
  const finished = useRef(false);

  const rungs = [...new Set(questions.map((q) => q.rungId))];
  const next = () => {
    if (at + 1 < questions.length) return setAt(at + 1);
    // A second press before the screen redraws must not steady the rungs twice.
    if (finished.current) return;
    finished.current = true;
    if (learnerId) for (const id of rungs) steadied(learnerId, id, !missed.current.has(id));
    setHeld(rungs.length - missed.current.size);
  };

  const q = questions[at];
  const from = q ? waypointById(q.rungId) : undefined;
  const step = from ? copy.steadyFrom(copy.grammarRouteLesson(waypointLabel(from))) : undefined;
  const first = (right: boolean) => {
    if (!right) missed.current.add(q.rungId);
  };
  return (
    <View testID="grammar-steady" style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top + 12 }]}>
      <Column wide style={styles.top}>
        <RoundBack onPress={leaveGrammar} label={copy.steadyBack} />
        <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
          {copy.steadyTitle}
        </Text>
      </Column>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]}>
        <Column wide style={styles.content}>
          {waiting ? null : questions.length === 0 ? (
            <Done title={copy.steadyNothing} />
          ) : held !== null ? (
            <Done
              title={copy.steadyDone}
              lines={[
                held > 0 ? copy.steadyDoneBody(held) : null,
                rungs.length - held > 0 ? copy.steadyAgain(rungs.length - held) : null,
              ]}
            />
          ) : q.task ? (
            <View key={`${at}-${q.task.id}`} style={styles.content}>
              {step ? (
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.from, { color: j.soft }]}>
                  {step}
                </Text>
              ) : null}
              <PutPage task={q.task} seed={visit} onFirst={first} onNext={next} />
            </View>
          ) : (
            <DrillPage key={`${at}-${q.drill.id}`} drill={q.drill} n={at} of={questions.length} from={step} onFirst={first} onNext={next} />
          )}
        </Column>
      </ScrollView>
    </View>
  );
}

const NO_QUESTIONS: readonly SteadyItem[] = [];

/** The questions for the rungs due at this moment. */
function dueItems(climbs: Parameters<typeof dueRungs>[0], visit: number): readonly SteadyItem[] {
  const start = Date.now();
  return steadySet(dueRungs(climbs, start), dayOf(start), visit);
}

function Done({ title, lines = [] }: { title: string; lines?: readonly (string | null)[] }) {
  const j = useJariya();
  return (
    <View testID="steady-done" style={styles.done}>
      <View style={styles.stage}>
        <StarStage use={{ name: 'star' }} size={200} hue={0} hidden />
      </View>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.doneTitle, { color: j.ink }]}>
        {title}
      </Text>
      {lines.filter(Boolean).map((line) => (
        <Text key={line} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.soft }]}>
          {line}
        </Text>
      ))}
      <Pressable
        testID="steady-back"
        accessibilityRole="button"
        onPress={leaveGrammar}
        style={({ pressed }) => [styles.button, { backgroundColor: j.buttonFill }, pressed && styles.pressed]}
      >
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonText, { color: j.buttonInk }]}>
          {copy.steadyBack}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 8 },
  title: { flex: 1, fontFamily: font.display, fontSize: 20, lineHeight: 26 },
  scroll: { flexGrow: 1 },
  content: { gap: 16, paddingTop: 8 },
  from: { fontFamily: font.ui, fontSize: 13, lineHeight: 19 },
  done: { gap: 12, paddingTop: 24 },
  stage: { alignItems: 'center', paddingBottom: 8 },
  doneTitle: { fontFamily: font.display, fontSize: 24, lineHeight: 30 },
  body: { fontFamily: font.ui, fontSize: 16, lineHeight: 23 },
  button: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, marginTop: 8 },
  buttonText: { fontFamily: font.uiSemiBold, fontSize: 16, lineHeight: 22 },
  pressed: { opacity: 0.85 },
});
