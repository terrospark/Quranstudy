import { useEffect, useState } from 'react';
import { stopSpeaking } from './speak';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Column } from '../../ui/primitives/Column';
import { DrillPage } from './ChapterPages';
import { coverPicture } from './content/pictures';
import { RoundBack, leaveGrammar } from './grammarNav';
import { placedAt, placementOver, placementQuestions, rungsBelow } from './placement';
import { waypointById, waypointLabel } from './route';
import { useDone, useRoute, useRouteLearnerId } from './routeStore';
import { hueOf, StarStage } from './StarStage';

/**
 * Find your step (ADR 0022): a short check for a Learner who is not a beginner. Questions climb the
 * ladder; two misses end it. The result is an offer: the rungs below are marked climbed only if the
 * Learner says so, they stay open, and they are not sent for Steadying. Nothing is scored.
 */
export function PlacementScreen() {
  // Leaving stops the voice and lets go of the clips loaded for it.
  useEffect(() => () => stopSpeaking(true), []);
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const learnerId = useRouteLearnerId();
  const done = useDone(learnerId);
  const skip = useRoute((s) => s.skip);
  const [questions] = useState(placementQuestions);
  const [begun, setBegun] = useState(false);
  const [answers, setAnswers] = useState<readonly boolean[]>([]);
  const [first, setFirst] = useState<boolean | null>(null);

  const over = placementOver(answers, questions.length);
  const start = placedAt(answers);
  const rung = start ? waypointById(start) : undefined;
  const below = rungsBelow(start, done);
  const q = questions[answers.length];

  const accept = () => {
    void haptics.success();
    if (learnerId) skip(learnerId, below);
    leaveGrammar();
  };

  return (
    <View testID="grammar-placement" style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top + 12 }]}>
      <Column wide style={styles.top}>
        <RoundBack onPress={leaveGrammar} label={copy.steadyBack} />
        <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
          {copy.placeTitle}
        </Text>
      </Column>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]}>
        <Column wide style={styles.content}>
          {!begun ? (
            <View style={styles.block} testID="placement-intro">
              <View style={styles.stage}>
                <StarStage use={{ name: 'goingTo' }} size={200} hue={0} hidden />
              </View>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.ink }]}>
                {copy.placeIntro}
              </Text>
              <Button testID="placement-begin" label={copy.placeBegin} onPress={() => setBegun(true)} filled />
            </View>
          ) : !over && q ? (
            <DrillPage
              key={q.drill.id}
              drill={q.drill}
              n={answers.length}
              of={questions.length}
              onFirst={(right) => setFirst((was) => was ?? right)}
              onNext={() => {
                setAnswers([...answers, first ?? true]);
                setFirst(null);
              }}
            />
          ) : (
            <View style={styles.block} testID="placement-result">
              <View style={styles.stage}>
                <StarStage use={(rung && coverPicture(rung.id)) ?? { name: 'star' }} size={200} hue={rung ? hueOf(rung.id) : 0} hidden />
              </View>
              {rung ? (
                <>
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, { color: j.soft }]}>
                    {`${copy.placeResult} · ${copy.ladderLevel(rung.level)}`}
                  </Text>
                  <Text accessibilityRole="header" testID="placement-rung" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.big, { color: j.ink }]}>
                    {`${copy.grammarRouteLesson(waypointLabel(rung))}: ${rung.point}`}
                  </Text>
                </>
              ) : (
                <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.big, { color: j.ink }]}>
                  {copy.placeTop}
                </Text>
              )}
              {below.length > 0 && learnerId ? (
                <>
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.soft }]}>
                    {rung ? copy.placeBelow(below.length) : copy.placeTopBody(below.length)}
                  </Text>
                  <Button testID="placement-accept" label={rung ? copy.placeAccept : copy.placeTopAccept} onPress={accept} filled />
                  <Button testID="placement-keep" label={copy.placeKeep} onPress={leaveGrammar} />
                </>
              ) : (
                <>
                  {rung && rungsBelow(start, []).length === 0 ? (
                    <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.soft }]}>
                      {copy.placeFirst}
                    </Text>
                  ) : null}
                  <Button testID="placement-keep" label={copy.steadyBack} onPress={leaveGrammar} filled />
                </>
              )}
            </View>
          )}
        </Column>
      </ScrollView>
    </View>
  );
}

function Button({ testID, label, onPress, filled = false }: { testID: string; label: string; onPress: () => void; filled?: boolean }) {
  const j = useJariya();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        filled ? { backgroundColor: j.buttonFill } : { borderWidth: 1, borderColor: j.cardBorder },
        pressed && styles.pressed,
      ]}
    >
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonText, { color: filled ? j.buttonInk : j.ink }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 8 },
  title: { flex: 1, fontFamily: font.display, fontSize: 20, lineHeight: 26 },
  scroll: { flexGrow: 1 },
  content: { gap: 16, paddingTop: 8 },
  block: { gap: 12, paddingTop: 24 },
  stage: { alignItems: 'center', paddingBottom: 8 },
  label: { fontFamily: font.uiSemiBold, fontSize: 13, lineHeight: 18 },
  big: { fontFamily: font.display, fontSize: 24, lineHeight: 30 },
  body: { fontFamily: font.ui, fontSize: 16, lineHeight: 23 },
  button: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  buttonText: { fontFamily: font.uiSemiBold, fontSize: 16, lineHeight: 22 },
  pressed: { opacity: 0.85 },
});
