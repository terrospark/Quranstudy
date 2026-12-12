import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { arabicLineHeight } from '../../theme/arabicLine';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Card } from '../../ui/primitives/Card';
import { Column } from '../../ui/primitives/Column';
import { useActiveLearnerId } from '../../api/queries';
import { Icon } from '../../ui/icons';
import { chapterFor } from './chapters';
import { EndingFall } from './EndingFall';
import { endingFallFor } from './ending';
import { RoundBack, leaveGrammar } from './grammarNav';
import { practiceFor, type Drill } from './practice';
import { waypointById, waypointLabel } from './route';
import { useDone, useRoute } from './routeStore';

/**
 * One chapter of the Madinah Route (ADR 0015): the course's lesson, in the course's order, taught
 * with an explanation, words, examples and practice. All of it is written fresh for Jariya (nothing
 * is copied from the book) and none of it is Quran: the Arabic is set in the Arabic UI font, never
 * the Mushaf font, and labelled "not from the Quran". Nothing is graded or sent to Review; marking a
 * chapter done is the Learner's own choice and never locks anything.
 */
export function RouteChapterScreen({ waypointId }: { waypointId: string }) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const learnerId = useActiveLearnerId() ?? null;
  const done = useDone(learnerId).includes(waypointId);
  const markDone = useRoute((s) => s.markDone);
  const waypoint = waypointById(waypointId);
  const chapter = chapterFor(waypointId);
  const drills = practiceFor(waypointId);
  const [idx, setIdx] = useState(0);
  const drill = drills[idx];
  const finish = () => {
    if (learnerId) markDone(learnerId, waypointId);
    leaveGrammar();
  };
  if (!waypoint || !chapter) {
    return (
      <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top + 12 }]} testID="route-chapter">
        <Column wide style={styles.content}>
          <RoundBack onPress={leaveGrammar} />
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.soft }]}>
            {copy.grammarTopicMissing}
          </Text>
        </Column>
      </View>
    );
  }
  return (
    <View style={[styles.screen, { backgroundColor: j.bg }]} testID="route-chapter">
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 32 }}>
        <Column wide style={styles.content}>
          <RoundBack onPress={leaveGrammar} />
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
            {copy.grammarRouteLesson(waypointLabel(waypoint))}
          </Text>
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
            {waypoint.point}
          </Text>
          <Card style={styles.card} testID="chapter-teach">
            {chapter.teach.map((para) => (
              <Text key={para} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.ink }]}>
                {para}
              </Text>
            ))}
          </Card>
          {endingFallFor(waypointId) ? <EndingFall /> : null}
          {chapter.words.length > 0 ? (
            <Card style={styles.card} testID="chapter-words">
              <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.section, { color: j.ink }]}>
                {copy.chapterWords}
              </Text>
              {chapter.words.map((w, i) => (
                <View
                  key={w.ar}
                  accessible
                  accessibilityLabel={`${w.ar}, ${w.en}`}
                  style={[styles.wordRow, i > 0 && { borderTopColor: j.cardBorder, borderTopWidth: StyleSheet.hairlineWidth }]}
                >
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.wordEn, { color: j.soft }]}>
                    {w.en}
                  </Text>
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.wordAr, { color: j.ink }]}>
                    {w.ar}
                  </Text>
                </View>
              ))}
            </Card>
          ) : null}
          {chapter.examples.length > 0 ? (
            <Card style={styles.card} testID="chapter-examples">
              <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.section, { color: j.ink }]}>
                {copy.chapterExamples}
              </Text>
              {chapter.examples.map((e, i) => (
                <View
                  key={e.ar}
                  accessible
                  accessibilityLabel={`${e.ar}, ${e.en}`}
                  style={[styles.example, i > 0 && { borderTopColor: j.cardBorder, borderTopWidth: StyleSheet.hairlineWidth }]}
                >
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.arabic, { color: j.ink }]}>
                    {e.ar}
                  </Text>
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, styles.center, { color: j.soft }]}>
                    {e.en}
                  </Text>
                </View>
              ))}
            </Card>
          ) : null}
          {chapter.words.length + chapter.examples.length > 0 || drills.length > 0 ? (
            <Text testID="chapter-not-quran" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.tag, { color: j.soft }]}>
              {copy.chapterNotQuran}
            </Text>
          ) : null}
          {drill ? (
            <>
              <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.section, { color: j.ink }]}>
                {copy.routePractice}
              </Text>
              <DrillCard
                key={drill.id}
                drill={drill}
                position={copy.routePracticeOf(idx + 1, drills.length)}
                last={idx === drills.length - 1}
                onNext={() => (idx === drills.length - 1 ? finish() : setIdx(idx + 1))}
              />
            </>
          ) : null}
          {done ? (
            <View testID="chapter-done" style={styles.doneRow}>
              <Icon name="check" color={j.accent} size={18} />
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.ink }]}>
                {copy.chapterIsDone}
              </Text>
            </View>
          ) : (
            <Pressable
              testID="chapter-mark-done"
              accessibilityRole="button"
              onPress={finish}
              style={({ pressed }) => [styles.outline, { borderColor: j.cardBorder }, pressed && styles.pressed]}
            >
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.nextText, { color: j.ink }]}>
                {copy.chapterMarkDone}
              </Text>
            </Pressable>
          )}
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
            {copy.routePracticeNote}
          </Text>
        </Column>
      </ScrollView>
    </View>
  );
}

function DrillCard({ drill, position, last, onNext }: { drill: Drill; position: string; last: boolean; onNext: () => void }) {
  const j = useJariya();
  const [wrong, setWrong] = useState<readonly number[]>([]);
  const [right, setRight] = useState(false);
  const pick = (i: number) => {
    if (right) return;
    if (i === drill.answer) {
      void haptics.success();
      setRight(true);
    } else if (!wrong.includes(i)) {
      setWrong([...wrong, i]);
    }
  };
  // With the gap filled, the sentence reads whole once the right option is chosen.
  const sentence = drill.ar && right && drill.optionsAr ? drill.ar.replace('ـــ', drill.options[drill.answer]) : drill.ar;
  return (
    <Card style={styles.card} testID={`drill-${drill.id}`}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
        {position}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.prompt, { color: j.ink }]}>
        {drill.prompt}
      </Text>
      {sentence ? (
        <View style={styles.sentenceBox}>
          <Text testID="drill-sentence" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.arabic, { color: j.ink }]}>
            {sentence}
          </Text>
        </View>
      ) : null}
      <View style={styles.options}>
        {drill.options.map((o, i) => {
          const isWrong = wrong.includes(i);
          const isRight = right && i === drill.answer;
          return (
            <Pressable
              key={o}
              testID={`drill-option-${i}`}
              accessibilityRole="button"
              accessibilityState={{ disabled: right || isWrong, selected: isRight }}
              accessibilityLabel={isWrong ? `${o}, ${copy.teacherTryAnother}` : isRight ? `${o}, ${copy.routePracticeRight}` : o}
              onPress={() => pick(i)}
              style={({ pressed }) => [
                styles.option,
                { borderColor: isRight ? j.accent : j.cardBorder, backgroundColor: j.card },
                isRight && styles.optionRight,
                isWrong && styles.optionWrong,
                pressed && styles.pressed,
              ]}
            >
              <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[drill.optionsAr ? styles.optionAr : styles.optionEn, { color: isWrong ? j.soft : j.ink }]}
              >
                {o}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {wrong.length > 0 && !right ? (
        <Text testID="drill-try" accessibilityLiveRegion="polite" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
          {copy.teacherTryAnother}
        </Text>
      ) : null}
      {right ? (
        <>
          <Text testID="drill-why" accessibilityLiveRegion="polite" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.ink }]}>
            {`${copy.routePracticeRight} ${drill.why}`}
          </Text>
          <Pressable
            testID="drill-next"
            accessibilityRole="button"
            onPress={onNext}
            style={({ pressed }) => [styles.next, { backgroundColor: j.buttonFill }, pressed && styles.pressed]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.nextText, { color: j.buttonInk }]}>
              {last ? copy.chapterMarkDone : copy.routePracticeNext}
            </Text>
          </Pressable>
        </>
      ) : null}
    </Card>
  );
}

const AR = 'NotoKufiArabic-Regular';
const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: 16 },
  title: { fontFamily: font.display, fontSize: 24, lineHeight: 30 },
  section: { fontFamily: font.display, fontSize: 18, lineHeight: 24 },
  center: { textAlign: 'center' },
  wordRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  wordEn: { flex: 1, minWidth: 0, fontFamily: font.ui, fontSize: 15, lineHeight: 21 },
  wordAr: { flexShrink: 1, fontFamily: AR, fontSize: 20, lineHeight: arabicLineHeight(20), writingDirection: 'rtl', textAlign: 'right' },
  example: { paddingVertical: 8, gap: 2 },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center', minHeight: 48 },
  outline: { minHeight: 48, borderRadius: 24, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  body: { fontFamily: font.ui, fontSize: 16, lineHeight: 23 },
  small: { fontFamily: font.ui, fontSize: 13, lineHeight: 19 },
  card: { paddingHorizontal: 16, paddingVertical: 16, borderRadius: 24, gap: 12 },
  prompt: { fontFamily: font.uiSemiBold, fontSize: 17, lineHeight: 24 },
  sentenceBox: { alignItems: 'center', gap: 4, paddingVertical: 8 },
  arabic: { fontFamily: AR, fontSize: 24, lineHeight: arabicLineHeight(24), writingDirection: 'rtl', textAlign: 'center' },
  tag: { fontFamily: font.ui, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  options: { gap: 8 },
  option: { minHeight: 52, borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8, justifyContent: 'center' },
  optionRight: { borderWidth: 2.5 },
  optionWrong: { borderStyle: 'dashed', opacity: 0.7 },
  optionAr: { fontFamily: AR, fontSize: 20, lineHeight: arabicLineHeight(20), writingDirection: 'rtl', textAlign: 'right' },
  optionEn: { fontFamily: font.ui, fontSize: 16, lineHeight: 22 },
  next: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  nextText: { fontFamily: font.uiSemiBold, fontSize: 16, lineHeight: 22 },
  pressed: { opacity: 0.85 },
});
