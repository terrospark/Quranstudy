import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { arabicLineHeight } from '../../theme/arabicLine';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { useReduceMotion } from '../orbits/useSkyMotion';
import type { ArEn } from './chapters';
import type { Drill } from './practice';
import { splitRuns } from './pages';
import { SentenceLine } from './RouteSentence';
import { hasSentence, sentenceAt } from './sentence';
import { SpeakButton } from './Speak';
import { speak } from './speak';
import { clipFor, drillLine } from './voice';

export const AR = 'NotoKufiArabic-Regular';

/** Arabic-Indic digits, for the big numeral behind a teaching page. */
const arabicDigits = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

/** The cover: a gold medallion with the lesson number, the point, and how the book works. */
export function CoverPage({ label, point, pages }: { label: string; point: string; pages: number }) {
  const j = useJariya();
  const reduce = useReduceMotion();
  return (
    <View style={styles.cover}>
      <Animated.View entering={reduce ? undefined : ZoomIn.springify().damping(12)} style={styles.medalSlot}>
        <View style={[styles.medal, { borderColor: j.gold, backgroundColor: j.bg }]}>
          <View style={styles.medalUpright}>
            <Text maxFontSizeMultiplier={1.3} style={[styles.medalText, { color: j.goldText }]}>
              {label}
            </Text>
          </View>
        </View>
      </Animated.View>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.coverTitle, { color: j.ink }]}>
        {point}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, styles.center, { color: j.goldText }]}>
        {copy.chapterCoverPages(pages)}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, styles.center, { color: j.soft }]}>
        {copy.chapterCoverHint}
      </Text>
    </View>
  );
}

/**
 * One paragraph of the explanation. A large faint numeral sits behind it, and every Arabic word in
 * it is set in the Arabic font and in gold, so the eye finds the Arabic first.
 */
export function TeachPage({ text, n }: { text: string; n: number }) {
  const j = useJariya();
  return (
    <View testID="chapter-teach" style={styles.teach}>
      <Text
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        maxFontSizeMultiplier={1}
        style={[styles.numeral, { color: withAlpha(j.gold, 0.18) }]}
      >
        {arabicDigits(n + 1)}
      </Text>
      {/* LRM: a paragraph that opens with an Arabic word must still read left to right. */}
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.teachText, { color: j.ink }]}>
        {'\u200E'}
        {splitRuns(text).map((r, i) =>
          r.ar ? (
            <Text
              key={i}
              testID="teach-arabic"
              // A voiced Arabic phrase reads itself aloud when tapped.
              onPress={clipFor(r.text) === null ? undefined : () => speak(clipFor(r.text) as number)}
              accessibilityRole={clipFor(r.text) === null ? undefined : 'button'}
              accessibilityHint={clipFor(r.text) === null ? undefined : copy.voiceListen}
              style={[styles.teachAr, { color: j.goldText }, clipFor(r.text) !== null && styles.voiced]}
            >
              {r.text}
            </Text>
          ) : (
            r.text
          ),
        )}
      </Text>
    </View>
  );
}

/** One tile: the Arabic face up; a tap turns it over to the English, and back. */
function WordTile({ word, i, turned, onTurn }: { word: ArEn; i: number; turned: boolean; onTurn: () => void }) {
  const j = useJariya();
  const reduce = useReduceMotion();
  const spin = useSharedValue(turned ? 180 : 0);
  useEffect(() => {
    spin.value = reduce ? (turned ? 180 : 0) : withTiming(turned ? 180 : 0, { duration: 420 });
  }, [turned, reduce, spin]);
  const front = useAnimatedStyle(() => ({ transform: [{ perspective: 700 }, { rotateY: `${spin.value}deg` }] }));
  const back = useAnimatedStyle(() => ({ transform: [{ perspective: 700 }, { rotateY: `${spin.value - 180}deg` }] }));
  return (
    <View style={styles.tileSlot}>
      <Pressable
        testID={`word-tile-${i}`}
        accessibilityRole="button"
        accessibilityState={{ expanded: turned }}
        accessibilityLabel={turned ? `${word.ar}, ${word.en}` : word.ar}
        onPress={onTurn}
        style={styles.tilePress}
      >
        <Animated.View style={[styles.tile, styles.face, { backgroundColor: j.card, borderColor: withAlpha(j.gold, 0.7) }, front]}>
          <Text maxFontSizeMultiplier={1.4} style={[styles.tileAr, { color: j.ink }]}>
            {word.ar}
          </Text>
        </Animated.View>
        <Animated.View style={[styles.tile, styles.face, { backgroundColor: j.bg, borderColor: j.gold }, back]}>
          <Text testID={turned ? `word-en-${i}` : undefined} maxFontSizeMultiplier={1.4} style={[styles.tileEn, { color: j.goldText }]}>
            {word.en}
          </Text>
        </Animated.View>
      </Pressable>
      {/* Beside the tile, not inside it: a button within a button is not valid on the web. */}
      <View style={styles.tileSpeak}>
        <SpeakButton text={word.ar} testID={`word-speak-${i}`} size={32} />
      </View>
    </View>
  );
}

/** The chapter's words as tiles to turn over, a little memory game with nothing to lose. */
export function WordsPage({ words }: { words: readonly ArEn[] }) {
  const j = useJariya();
  const [turned, setTurned] = useState<readonly number[]>([]);
  const all = turned.length === words.length;
  const turn = (i: number) => {
    const next = turned.includes(i) ? turned.filter((x) => x !== i) : [...turned, i];
    void (next.length === words.length && !all ? haptics.success() : haptics.select());
    setTurned(next);
  };
  return (
    <View testID="chapter-words" style={styles.gap}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.section, { color: j.ink }]}>
        {copy.chapterWords}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
        {copy.chapterWordsHint}
      </Text>
      <View style={styles.tiles}>
        {words.map((w, i) => (
          <WordTile key={w.ar} word={w} i={i} turned={turned.includes(i)} onTurn={() => turn(i)} />
        ))}
      </View>
      <Text
        testID="words-turned"
        accessibilityLiveRegion="polite"
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={[styles.small, styles.center, { color: all ? j.goldText : j.soft }]}
      >
        {all ? copy.chapterWordsAll : copy.chapterWordsTurned(turned.length, words.length)}
      </Text>
    </View>
  );
}

/** One example on a slate: read the Arabic aloud first, then tap for the meaning. */
export function ExamplePage({ example, n, of }: { example: ArEn; n: number; of: number }) {
  const j = useJariya();
  const reduce = useReduceMotion();
  const [shown, setShown] = useState(false);
  const size = example.ar.length > 28 ? 26 : 32;
  return (
    <View testID="chapter-examples" style={styles.gap}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
        {copy.chapterExampleOf(n + 1, of)}
      </Text>
      <View style={[styles.slate, { borderColor: j.cardBorder, backgroundColor: j.card }]}>
        <Text
          testID="example-ar"
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          style={{ fontFamily: AR, fontSize: size, lineHeight: arabicLineHeight(size), color: j.ink, textAlign: 'center', writingDirection: 'rtl' }}
        >
          {example.ar}
        </Text>
        <View style={styles.speakRow}>
          <SpeakButton text={example.ar} testID="example-speak" />
        </View>
        {shown ? (
          <Animated.View entering={reduce ? undefined : FadeInDown.springify()}>
            <Text
              testID="example-en"
              accessibilityLiveRegion="polite"
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              style={[styles.exampleEn, { color: j.ink }]}
            >
              {example.en}
            </Text>
          </Animated.View>
        ) : null}
      </View>
      {shown ? null : (
        <>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, styles.center, { color: j.soft }]}>
            {copy.chapterExampleHint}
          </Text>
          <Pressable
            testID="example-show"
            accessibilityRole="button"
            onPress={() => {
              void haptics.select();
              setShown(true);
            }}
            style={({ pressed }) => [styles.outline, { borderColor: j.gold }, pressed && styles.pressed]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonText, { color: j.ink }]}>
              {copy.chapterExampleShow}
            </Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

/** One practice question. Wrong picks fade and stay; the right one rings and says why. */
export function DrillPage({
  drill,
  n,
  of,
  onNext,
  onFirst,
  from,
}: {
  drill: Drill;
  n: number;
  of: number;
  onNext: () => void;
  /** Told once, at the first pick: whether it was the right one. */
  onFirst?: (right: boolean) => void;
  /** Where the question comes from, when it is not the chapter on screen. */
  from?: string;
}) {
  const j = useJariya();
  const [wrong, setWrong] = useState<readonly number[]>([]);
  const [right, setRight] = useState(false);
  const pick = (i: number) => {
    if (right) return;
    if (wrong.length === 0) onFirst?.(i === drill.answer);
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
    <View style={styles.gap} testID={`drill-${drill.id}`}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
        {`${copy.routePractice} · ${copy.routePracticeOf(n + 1, of)}${from ? ` · ${from}` : ''}`}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.prompt, { color: j.ink }]}>
        {drill.prompt}
      </Text>
      {sentence ? (
        <View style={[styles.slate, { borderColor: right ? j.gold : j.cardBorder, backgroundColor: j.card }]}>
          <Text testID="drill-sentence" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.arabic, { color: j.ink }]}>
            {sentence}
          </Text>
          {drill.optionsAr && !right ? null : (
            <View style={styles.speakRow}>
              <SpeakButton text={drillLine(drill)} testID="drill-speak" />
            </View>
          )}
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
                { borderColor: isRight ? j.gold : j.cardBorder, backgroundColor: isRight ? withAlpha(j.gold, 0.1) : j.card },
                isRight && styles.optionRight,
                isWrong && styles.optionWrong,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.optionRow}>
                <Text
                  maxFontSizeMultiplier={MAX_FONT_SCALE}
                  style={[styles.flex, drill.optionsAr ? styles.optionAr : styles.optionEn, { color: isWrong ? j.soft : j.ink }]}
                >
                  {o}
                </Text>
                {isRight ? (
                  <View style={[styles.tick, { backgroundColor: j.gold }]}>
                    <Icon name="check" color={j.bg} size={14} />
                  </View>
                ) : null}
              </View>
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
          <View style={[styles.why, { backgroundColor: withAlpha(j.gold, 0.1), borderColor: withAlpha(j.gold, 0.45) }]}>
            <Icon name="check" color={j.goldText} size={18} />
            <Text testID="drill-why" accessibilityLiveRegion="polite" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, styles.whyText, { color: j.ink }]}>
              {'\u200E'}
              <Text style={{ fontFamily: font.uiSemiBold, color: j.goldText }}>{copy.routePracticeRight} </Text>
              {splitRuns(drill.why).map((r, k) =>
                r.ar ? (
                  <Text key={k} style={[styles.inlineAr, { color: j.goldText }]}>
                    {r.text}
                  </Text>
                ) : (
                  r.text
                ),
              )}
            </Text>
          </View>
          <Pressable
            testID="drill-next"
            accessibilityRole="button"
            onPress={onNext}
            style={({ pressed }) => [styles.filled, { backgroundColor: j.buttonFill }, pressed && styles.pressed]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonText, { color: j.buttonInk }]}>
              {copy.routePracticeNext}
            </Text>
          </Pressable>
        </>
      ) : null}
    </View>
  );
}

/** The last page: the Route's sentence as it stands after this chapter, and the done mark. */
export function FinishPage({
  waypointId,
  done,
  canMark = true,
  onDone,
  onBack,
}: {
  waypointId: string;
  done: boolean;
  /** False when no Learner is known yet, so there is nobody to keep the mark for. */
  canMark?: boolean;
  onDone: () => void;
  onBack: () => void;
}) {
  const j = useJariya();
  const s = sentenceAt(waypointId);
  // Only the rungs that build the sentence show it; the course note belongs to those rungs too.
  const own = hasSentence(waypointId);
  return (
    <View testID="chapter-finish" style={styles.gap}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.section, styles.center, { color: j.ink }]}>
        {own ? copy.chapterFinishTitle : copy.ladderStepEnd}
      </Text>
      {own ? (
        <>
          <View style={[styles.slate, { borderColor: j.gold, backgroundColor: j.bg }]}>
            <SentenceLine waypointId={waypointId} />
            <Text testID="finish-english" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.exampleEn, { color: j.ink }]}>
              {s.english}
            </Text>
          </View>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, styles.center, { color: j.soft }]}>
            {copy.chapterFinishBody}
          </Text>
        </>
      ) : null}
      {done || !canMark ? (
        <>
          {done ? (
            <View testID="chapter-done" style={styles.doneRow}>
              <Icon name="check" color={j.accent} size={18} />
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.ink }]}>
                {copy.chapterIsDone}
              </Text>
            </View>
          ) : null}
          <Pressable
            testID="chapter-back-route"
            accessibilityRole="button"
            onPress={onBack}
            style={({ pressed }) => [styles.outline, { borderColor: j.cardBorder }, pressed && styles.pressed]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonText, { color: j.ink }]}>
              {copy.chapterBackToRoute}
            </Text>
          </Pressable>
        </>
      ) : (
        <Pressable
          testID="chapter-mark-done"
          accessibilityRole="button"
          onPress={onDone}
          style={({ pressed }) => [styles.filled, { backgroundColor: j.buttonFill }, pressed && styles.pressed]}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonText, { color: j.buttonInk }]}>
            {copy.chapterMarkDone}
          </Text>
        </Pressable>
      )}
      {own ? (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, styles.center, { color: j.soft }]}>
          {copy.routePracticeNote}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 14 },
  center: { textAlign: 'center' },
  body: { fontFamily: font.ui, fontSize: 16, lineHeight: 23 },
  small: { fontFamily: font.ui, fontSize: 13, lineHeight: 19 },
  section: { fontFamily: font.display, fontSize: 20, lineHeight: 26 },
  cover: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingVertical: 12 },
  medalSlot: { width: 150, height: 150, alignItems: 'center', justifyContent: 'center' },
  medal: { width: 108, height: 108, borderRadius: 18, borderWidth: 3, transform: [{ rotate: '45deg' }], alignItems: 'center', justifyContent: 'center' },
  medalUpright: { transform: [{ rotate: '-45deg' }] },
  medalText: { fontFamily: font.display, fontSize: 34, lineHeight: 40 },
  coverTitle: { fontFamily: font.display, fontSize: 28, lineHeight: 34, textAlign: 'center' },
  teach: { flexGrow: 1, minHeight: 220, justifyContent: 'center', paddingVertical: 8 },
  numeral: { position: 'absolute', bottom: -18, right: -4, fontFamily: AR, fontSize: 120, lineHeight: 170 },
  teachText: { fontFamily: font.uiMedium, fontSize: 19, lineHeight: 32, writingDirection: 'ltr', textAlign: 'left' },
  teachAr: { fontFamily: AR, fontSize: 21 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' },
  tileSlot: { width: '47%', minWidth: 0, height: 86 },
  tilePress: { flex: 1 },
  tileSpeak: { position: 'absolute', top: 5, left: 5 },
  speakRow: { alignItems: 'center' },
  voiced: { textDecorationLine: 'underline', textDecorationStyle: 'dotted' },
  tile: { borderWidth: 2, borderRadius: 18, alignItems: 'center', justifyContent: 'center', padding: 8 },
  face: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backfaceVisibility: 'hidden' },
  tileAr: { fontFamily: AR, fontSize: 24, lineHeight: arabicLineHeight(24), textAlign: 'center', writingDirection: 'rtl' },
  tileEn: { fontFamily: font.uiSemiBold, fontSize: 16, lineHeight: 22, textAlign: 'center' },
  slate: { borderWidth: 1.5, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 18, gap: 10, alignItems: 'stretch' },
  exampleEn: { fontFamily: font.display, fontSize: 18, lineHeight: 25, textAlign: 'center' },
  prompt: { fontFamily: font.uiSemiBold, fontSize: 18, lineHeight: 25 },
  arabic: { fontFamily: AR, fontSize: 26, lineHeight: arabicLineHeight(26), writingDirection: 'rtl', textAlign: 'center' },
  options: { gap: 8 },
  option: { minHeight: 52, borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8, justifyContent: 'center' },
  optionRight: { borderWidth: 2.5 },
  optionWrong: { borderStyle: 'dashed', opacity: 0.6 },
  optionAr: { fontFamily: AR, fontSize: 20, lineHeight: arabicLineHeight(20), writingDirection: 'rtl', textAlign: 'right' },
  optionEn: { fontFamily: font.ui, fontSize: 16, lineHeight: 22 },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center', minHeight: 48 },
  outline: { minHeight: 48, borderRadius: 24, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  filled: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  buttonText: { fontFamily: font.uiSemiBold, fontSize: 16, lineHeight: 22 },
  pressed: { opacity: 0.85 },
  flex: { flex: 1 },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tick: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  why: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderWidth: 1, borderRadius: 16, padding: 12 },
  whyText: { flex: 1, writingDirection: 'ltr', textAlign: 'left' },
  inlineAr: { fontFamily: AR, fontSize: 17 },
});
