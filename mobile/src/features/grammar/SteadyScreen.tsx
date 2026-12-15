import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Column } from '../../ui/primitives/Column';
import { DrillPage } from './ChapterPages';
import { RoundBack, leaveGrammar } from './grammarNav';
import { waypointById, waypointLabel } from './route';
import { useClimbs, useRoute, useRouteLearnerId } from './routeStore';
import { dayOf, dueRungs, steadyQuestions } from './steady';

/**
 * Steadying (ADR 0022): rungs climbed before come back after 1, 3, 7 and 21 days for a few mixed
 * questions. A rung holds when its questions were right at the first pick; otherwise it comes back
 * tomorrow. Nothing is scored, nothing is red, and it can be left at any point.
 */
export function SteadyScreen() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const learnerId = useRouteLearnerId();
  const climbs = useClimbs(learnerId);
  const steadied = useRoute((s) => s.steadied);
  // The set is fixed when the screen opens, so steadying a rung does not reshuffle the questions.
  const [questions] = useState(() => {
    const start = Date.now();
    return steadyQuestions(dueRungs(climbs, start), dayOf(start));
  });
  const [at, setAt] = useState(0);
  const missed = useRef(new Set<string>());
  const [held, setHeld] = useState<number | null>(null);

  const rungs = [...new Set(questions.map((q) => q.rungId))];
  const next = () => {
    if (at + 1 < questions.length) return setAt(at + 1);
    if (learnerId) for (const id of rungs) steadied(learnerId, id, !missed.current.has(id));
    setHeld(rungs.length - missed.current.size);
  };

  const q = questions[at];
  const from = q ? waypointById(q.rungId) : undefined;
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
          {questions.length === 0 ? (
            <Done title={copy.steadyNothing} />
          ) : held !== null ? (
            <Done
              title={copy.steadyDone}
              lines={[
                held > 0 ? copy.steadyDoneBody(held) : null,
                rungs.length - held > 0 ? copy.steadyAgain(rungs.length - held) : null,
              ]}
            />
          ) : (
            <DrillPage
              key={`${at}-${q.drill.id}`}
              drill={q.drill}
              n={at}
              of={questions.length}
              from={from ? copy.steadyFrom(copy.grammarRouteLesson(waypointLabel(from))) : undefined}
              onFirst={(right) => {
                if (!right) missed.current.add(q.rungId);
              }}
              onNext={next}
            />
          )}
        </Column>
      </ScrollView>
    </View>
  );
}

function Done({ title, lines = [] }: { title: string; lines?: readonly (string | null)[] }) {
  const j = useJariya();
  return (
    <View testID="steady-done" style={styles.done}>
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
  done: { gap: 12, paddingTop: 24 },
  doneTitle: { fontFamily: font.display, fontSize: 24, lineHeight: 30 },
  body: { fontFamily: font.ui, fontSize: 16, lineHeight: 23 },
  button: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, marginTop: 8 },
  buttonText: { fontFamily: font.uiSemiBold, fontSize: 16, lineHeight: 22 },
  pressed: { opacity: 0.85 },
});
