import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown, ZoomIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useAnnounce } from '../../ui/a11y';
import { Icon } from '../../ui/icons';
import { quranLtr } from '../../ui/quranDirection';
import { useReduceMotion } from '../orbits/useSkyMotion';
import type { ArEn } from './chapters';
import { answerPicture, coverPicture, type PictureUse } from './content/pictures';
import { difference } from './forms';
import type { Drill } from './practice';
import type { Waypoint } from './route';
import { plain, splitRuns } from './pages';
import { SentenceLine } from './RouteSentence';
import { hasSentence, sentenceAt } from './sentence';
import { AR, AR_MARK, arLine } from './arabicFace';
import { SpeakButton, useWarm } from './Speak';
import { speak } from './speak';
import { hueOf, stageColours, StarStage, type Hue } from './StarStage';
import { clipFor, drillLine } from './voice';

export { AR };

/** A vowel mark or ending shown on its own short line, such as the kasra: drawn larger so it can be read. */
const MARK = /^ـ[\u064b-\u0652]+$/;

/** The name the lesson gives a mark straight after showing it: drawn inside the mark's chip. */
const MARK_NAME = /^ \((fatha|kasra|damma)\)/;

/** Punctuation straight after an Arabic phrase: kept on the phrase's line. */
const CLOSING = /^[.,:;!?”’)]+\s*/;

/** Arabic-Indic digits, for the big numeral behind a teaching page. */
export const arabicDigits = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

/** A stage's size on this screen: smaller on a short phone or beside very large text, so the words stay in sight. */
function useStageSize(full: number): number {
  const { height, fontScale } = useWindowDimensions();
  return Math.round(height < 700 || fontScale > 1.5 ? full * 0.7 : full);
}

/** The cover: the rung's picture on its star with the lesson number on a small gold medallion, the point, and how the book works. */
export function CoverPage({
  label,
  point,
  pages,
  picture = null,
  hue = 0,
  hint = copy.chapterCoverHint,
}: {
  label: string;
  point: string;
  pages: number;
  picture?: PictureUse | null;
  hue?: Hue;
  hint?: string;
}) {
  const j = useJariya();
  const reduce = useReduceMotion();
  const stage = useStageSize(236);
  return (
    <View style={styles.cover}>
      <Animated.View entering={reduce ? undefined : ZoomIn.springify().damping(12)} style={picture ? styles.coverStage : styles.medalSlot}>
        {picture ? <StarStage use={picture} size={stage} hue={hue} hidden /> : null}
        <View style={[styles.medal, picture && styles.medalSmall, { borderColor: j.gold, backgroundColor: j.bg }]}>
          <View style={styles.medalUpright}>
            <Text maxFontSizeMultiplier={1.3} style={[styles.medalText, picture && styles.medalTextSmall, { color: j.goldText }]}>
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
        {hint}
      </Text>
    </View>
  );
}

/** A kasra or kasratan: the marks written under the line. */
const LOW_MARK = /[\u064d\u0650]/;

/** The pitch of the lesson text: how far apart its rows sit. */
const TEACH_PITCH = 48;

/** The reader's text size, as far as the lessons follow it. */
const useFontScale = (most = MAX_FONT_SCALE) => Math.min(Math.max(useWindowDimensions().fontScale, 1), most);

/**
 * An Arabic word in the lesson text keeps its full line (59 at size 25), which is taller than the row.
 * These margins let the spare room lap over the rows above and below, so the rows stay 48 apart and the
 * word sits on the same baseline as the English beside it.
 */
function useArabicLift() {
  const fs = useFontScale();
  return { marginTop: -6.75 * fs, marginBottom: -4.25 * fs };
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
      <TeachText text={text} />
    </View>
  );
}

/**
 * Explanation text with its Arabic set apart, on a teaching page and in the note (ADR 0030).
 *
 * Laid out word by word, not as one paragraph of nested text: a line drawn by the text engine under
 * Arabic inside an English paragraph lands in the wrong place, so each Arabic word is its own box
 * and carries its own line, exactly as wide as the word.
 */
export function TeachText({ text, testID = 'teach-text' }: { text: string; testID?: string }) {
  const j = useJariya();
  const lift = useArabicLift();
  const runs = splitRuns(text);
  const voiced = [...new Set(runs.filter((r) => r.ar && clipFor(r.text) !== null).map((r) => r.text))];
  useWarm(...voiced);
  return (
      <View
        testID={testID}
        accessible
        accessibilityLabel={plain(text)}
        accessibilityActions={voiced.map((t, i) => ({ name: `speak-${i}`, label: `${copy.voiceListen}: ${t}` }))}
        onAccessibilityAction={(e) => {
          const t = voiced[Number(e.nativeEvent.actionName.slice(6))];
          if (t !== undefined) speak(clipFor(t) as number);
        }}
        style={styles.teachFlow}
      >
        {runs.map((r, i) => {
          // A mark's name is drawn in its chip, so the text after the mark starts past it.
          const tail = (n: number) => (MARK.test(runs[n - 1].text.trim()) ? runs[n].text.replace(MARK_NAME, '') : runs[n].text);
          if (r.sound) {
            // A sound in English letters is a tile, so “the vowel a” can never read as the word “a”.
            const next = runs[i + 1] && !runs[i + 1].ar && !runs[i + 1].sound ? runs[i + 1].text : '';
            const after = CLOSING.exec(next);
            return (
              <View key={i} style={[styles.teachHold, (after ? /\s$/.test(after[0]) : /^\s/.test(next)) && styles.teachGap]}>
                <View testID="teach-sound" style={[styles.teachSound, { backgroundColor: withAlpha(j.ink, 0.07), borderColor: withAlpha(j.ink, 0.22) }]}>
                  <Text maxFontSizeMultiplier={1.2} style={[styles.teachSoundText, { color: j.ink }]}>
                    {r.text}
                  </Text>
                </View>
                {after ? (
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.teachText, { color: j.ink }]}>
                    {after[0].trim()}
                  </Text>
                ) : null}
              </View>
            );
          }
          if (!r.ar) {
            // Punctuation straight after Arabic or a sound was drawn with it, so it cannot start a line.
            const rest = i > 0 && (runs[i - 1].ar || runs[i - 1].sound) ? tail(i).replace(CLOSING, '') : r.text;
            return teachWords(rest).map((w, k) => (
              <Text key={`${i}-${k}`} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.teachText, { color: j.ink }, w.gap && styles.teachGap]}>
                {w.text}
              </Text>
            ));
          }
          const clip = clipFor(r.text);
          const next = runs[i + 1] && !runs[i + 1].ar ? tail(i + 1) : null;
          const after = next === null ? null : CLOSING.exec(next);
          const gap = after ? /\s$/.test(after[0]) : /^\s/.test(next ?? '');
          const named = MARK.test(r.text.trim()) ? MARK_NAME.exec(runs[i + 1]?.text ?? '') : null;
          const mark = after ? (
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.teachText, { color: j.ink }]}>
              {after[0].trim()}
            </Text>
          ) : null;
          const words = r.text.trim().split(/\s+/);
          const phrase = words.map((w, k) => MARK.test(w) ? (
            // A mark on its own: a chip of fixed height, so it can never push into the lines around it.
            <View key={k} testID="teach-mark" style={[styles.teachChip, { backgroundColor: withAlpha(j.gold, 0.14), borderColor: withAlpha(j.gold, 0.4) }]}>
              <View style={styles.teachChipGlyph}>
                <Text maxFontSizeMultiplier={1} style={[styles.teachChipAr, LOW_MARK.test(w) ? styles.teachChipLow : styles.teachChipHigh, { color: j.goldText }]}>
                  {w}
                </Text>
              </View>
              {named ? (
                <Text maxFontSizeMultiplier={1.2} style={[styles.teachChipName, { color: j.goldText }]}>
                  {named[1]}
                </Text>
              ) : null}
            </View>
          ) : (
            <View key={k} style={lift}>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.teachAr, { color: j.goldText }]}>
                {w}
              </Text>
              {clip === null ? null : <View testID="teach-line" style={[styles.teachLine, { backgroundColor: withAlpha(j.gold, 0.7) }]} />}
            </View>
          ));
          const body = clip === null ? (
            <View testID="teach-arabic" style={styles.teachPhrase}>
              {phrase}
            </View>
          ) : (
            <Pressable
              testID="teach-arabic"
              // A voiced Arabic phrase reads itself aloud when tapped.
              onPress={() => speak(clip)}
              hitSlop={{ top: 2, bottom: 2, left: 4, right: 4 }}
              style={({ pressed }) => [styles.teachPhrase, pressed && styles.teachPressed]}
            >
              {phrase}
            </Pressable>
          );
          return (
            <View key={i} style={[styles.teachHold, gap && styles.teachGap]}>
              {body}
              {mark}
            </View>
          );
        })}
      </View>
  );
}

/**
 * A line of a drill, inside a Text: Arabic in gold, and each sound in English letters on a tinted
 * ground between narrow gaps that never break across lines, so it stands apart from the words around it.
 */
export function Sounded({ text }: { text: string }) {
  const j = useJariya();
  const runs = splitRuns(text);
  return runs.map((r, k) =>
    r.ar ? (
      <Text key={k} style={[styles.inlineAr, { color: j.goldText }]}>
        {r.text}
      </Text>
    ) : r.sound ? (
      <Text key={k} testID="drill-sound" style={[styles.inlineSound, { color: j.ink, backgroundColor: withAlpha(j.ink, 0.09) }]}>
        {/* No gap before punctuation, so a comma or colon stays against the sound. */}
        {`\u202F${r.text}${/^[.,:;!?]/.test(runs[k + 1]?.text ?? '') ? '' : '\u202F'}`}
      </Text>
    ) : (
      r.text
    ),
  );
}

/** Line height for English text with lesson Arabic (size 22) inside it: just over the Arabic face's own line, 44.9. */
export const TALL_LINE = 46;
const hasArabic = (text: string) => splitRuns(text).some((r) => r.ar);

/** The words of a piece of English, each knowing whether a space follows it. */
function teachWords(text: string): { text: string; gap: boolean }[] {
  return [...text.matchAll(/(\S+)(\s*)/g)].map((m) => ({ text: m[1], gap: m[2].length > 0 }));
}

/** Vowel marks and the carrier line: they add no width to a word. */
const HARAKAT = /[\u0640\u064b-\u0652\u0670]/g;

/**
 * A word that is too wide for its card is drawn smaller, on one line, so the card never cuts it. The
 * browser cannot shrink text to fit, so there the word wraps instead.
 */
const ONE_LINE = Platform.OS === 'web' ? {} : ({ numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.7 } as const);

/** One tile: the Arabic face up; a tap turns it over to the English, and back. */
function WordTile({ word, i, turned, onTurn }: { word: ArEn; i: number; turned: boolean; onTurn: () => void }) {
  const j = useJariya();
  const reduce = useReduceMotion();
  // A card that gives how a word sounds and then what it means: the sound on its own line, the rest under it.
  const said = /^\{([^{}]+)\}[:,] (.+)$/.exec(word.en);
  // The card grows with the reader's text size, and a long phrase takes the whole row so it stays on one line.
  const fs = useFontScale(1.4);
  const letters = word.ar.replace(HARAKAT, '').length;
  const wide = letters >= 9;
  // Six to eight letters fill a narrow phone's card at full size, so they are set a little smaller.
  const snug = !wide && letters >= 6;
  const spin = useSharedValue(turned ? 180 : 0);
  useEffect(() => {
    spin.value = reduce ? (turned ? 180 : 0) : withTiming(turned ? 180 : 0, { duration: 420 });
  }, [turned, reduce, spin]);
  const front = useAnimatedStyle(() => ({ transform: [{ perspective: 700 }, { rotateY: `${spin.value}deg` }] }));
  const back = useAnimatedStyle(() => ({ transform: [{ perspective: 700 }, { rotateY: `${spin.value - 180}deg` }] }));
  return (
    <View style={[styles.tileSlot, wide && styles.tileWide, { height: Math.round(98 * fs) }]}>
      <Pressable
        testID={`word-tile-${i}`}
        accessibilityRole="button"
        accessibilityState={{ expanded: turned }}
        accessibilityLabel={turned ? `${word.ar}, ${plain(word.en)}` : word.ar}
        onPress={onTurn}
        style={styles.tilePress}
      >
        <Animated.View style={[styles.tile, styles.face, { backgroundColor: j.card, borderColor: withAlpha(j.gold, 0.7) }, front]}>
          <Text maxFontSizeMultiplier={1.4} {...ONE_LINE} style={[styles.tileAr, snug && styles.tileArSnug, { color: j.ink }]}>
            {word.ar}
          </Text>
        </Animated.View>
        <Animated.View style={[styles.tile, styles.face, styles.tileBack, { backgroundColor: j.bg, borderColor: j.gold }, back]}>
          <Text testID={turned ? `word-en-${i}` : undefined} maxFontSizeMultiplier={1.4} style={[styles.tileEn, { color: j.goldText }]}>
            <Sounded text={said ? `{${said[1]}}` : word.en} />
            {said ? (
              <Text style={styles.tileNote}>
                {'\n'}
                <Sounded text={said[2]} />
              </Text>
            ) : null}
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
export function ExamplePage({ example, n, of, picture = null, hue = 0 }: { example: ArEn; n: number; of: number; picture?: PictureUse | null; hue?: Hue }) {
  const j = useJariya();
  const reduce = useReduceMotion();
  const [shown, setShown] = useState(false);
  const long = example.ar.length > 28;
  // With no picture to look at, the sentence itself is what fills the page.
  const size = picture ? (long ? 32 : 40) : long ? 38 : 50;
  const stage = useStageSize(200);
  const c = stageColours(j, hue);
  const edge = c.edge;
  return (
    <View testID="chapter-examples" style={styles.gap}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
        {copy.chapterExampleOf(n + 1, of)}
      </Text>
      {picture ? (
        <View style={styles.stageRow}>
          <StarStage use={picture} size={stage} hue={hue} />
        </View>
      ) : null}
      <View testID="example-slate" style={[styles.slate, { borderColor: edge, backgroundColor: picture || j.highContrast ? j.card : c.wash }, picture ? null : styles.slateTall]}>
        {picture ? <View style={[styles.tail, { borderColor: edge, backgroundColor: j.card }]} /> : null}
        <Text
          testID="example-ar"
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          style={{ fontFamily: AR, fontSize: size, lineHeight: arLine(size), color: j.ink, textAlign: 'center', writingDirection: 'rtl' }}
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
              <Sounded text={example.en} />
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

/** What to look at after a wrong pick, said only when the forms themselves show it for certain. */
function missLine(drill: Drill, picked: number, lead: string = copy.teacherTryAnother): string {
  const d = drill.optionsAr ? difference(drill.options[drill.answer], drill.options[picked]) : null;
  const why = {
    alTanwin: copy.missAlTanwin,
    ending: copy.missEnding,
    al: copy.missAl,
    feminine: copy.missFeminine,
    vowels: copy.missVowels,
  };
  return d ? `${lead} ${why[d]}` : lead;
}

/** One practice question. Wrong picks fade and stay, and say what to look at; the right one rings and says why. */
export function DrillPage({
  drill,
  n,
  of,
  onNext,
  onFirst,
  onIdea,
  again = false,
  from,
  reveal = false,
}: {
  drill: Drill;
  n: number;
  of: number;
  onNext: () => void;
  /** Told once, at the first pick: whether it was the right one. */
  onFirst?: (right: boolean) => void;
  /** Goes back to the idea this question tests; offered after a wrong pick. */
  onIdea?: () => void;
  /** The question was missed before and is asked once more. */
  again?: boolean;
  /** Where the question comes from, when it is not the chapter on screen. */
  from?: string;
  /** A first pick that misses shows the answer and its reason at once, instead of asking for another (ADR 0030). */
  reveal?: boolean;
}) {
  const j = useJariya();
  const reduce = useReduceMotion();
  const [wrong, setWrong] = useState<readonly number[]>([]);
  const [right, setRight] = useState(false);
  /** The answer is on show without having been picked. */
  const shown = reveal && !right && wrong.length > 0;
  const settled = right || shown;
  const miss = wrong.length > 0 ? missLine(drill, wrong[wrong.length - 1], reveal ? copy.drillAnswerShown : undefined) : null;
  useAnnounce(right ? copy.routePracticeRight : shown ? `${miss} ${drill.options[drill.answer]}` : miss, wrong.length);
  const pick = (i: number) => {
    if (settled) return;
    if (wrong.length === 0) onFirst?.(i === drill.answer);
    if (i === drill.answer) {
      void haptics.success();
      setRight(true);
    } else if (!wrong.includes(i)) {
      setWrong([...wrong, i]);
    }
  };
  // With the gap filled, the sentence reads whole once the right option is chosen.
  // Its picture comes with the answer, never before it: it could give the answer away.
  const picture = settled ? answerPicture(drill.id, drillLine(drill)) : null;
  const stage = useStageSize(150);
  const sentence = drill.ar && settled && drill.optionsAr ? drill.ar.replace('ـــ', drill.options[drill.answer]) : drill.ar;
  return (
    <View style={styles.gap} testID={`drill-${drill.id}`}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
        {`${again ? copy.routeAgain : copy.routePractice} · ${copy.routePracticeOf(n + 1, of)}${from ? ` · ${from}` : ''}`}
      </Text>
      <Text testID="drill-prompt" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.prompt, hasArabic(drill.prompt) && styles.tallLine, { color: j.ink }]}>
        <Sounded text={drill.prompt} />
      </Text>
      {sentence ? (
        <View style={[styles.slate, { borderColor: settled ? j.gold : j.cardBorder, backgroundColor: j.card }]}>
          {picture ? (
            <Animated.View testID="drill-picture" entering={reduce ? undefined : ZoomIn.springify().damping(14)} style={styles.stageRow}>
              <StarStage use={picture} size={stage} hue={0} hidden />
            </Animated.View>
          ) : null}
          <Text testID="drill-sentence" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.arabic, { color: j.ink }]}>
            {sentence}
          </Text>
          {drill.optionsAr && !settled ? null : (
            <View style={styles.speakRow}>
              <SpeakButton text={drillLine(drill)} testID="drill-speak" />
            </View>
          )}
        </View>
      ) : null}
      <View style={styles.options}>
        {drill.options.map((o, i) => {
          const isWrong = wrong.includes(i);
          const isRight = settled && i === drill.answer;
          return (
            <Pressable
              key={o}
              testID={`drill-option-${i}`}
              accessibilityRole="button"
              accessibilityState={{ disabled: settled || isWrong, selected: isRight }}
              accessibilityLabel={isWrong ? (reveal ? o : `${o}, ${copy.teacherTryAnother}`) : isRight ? `${o}, ${shown ? copy.drillAnswerShown : copy.routePracticeRight}` : o}
              onPress={() => pick(i)}
              style={({ pressed }) => [
                styles.option,
                drill.optionsAr && styles.optionTight,
                { borderColor: isRight ? j.gold : j.cardBorder, backgroundColor: isRight ? withAlpha(j.gold, 0.1) : j.card },
                isRight && styles.optionRight,
                isWrong && styles.optionWrong,
                pressed && styles.keyDown,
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
      {miss !== null && !right ? (
        <Text testID="drill-try" accessibilityLiveRegion="polite" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
          {miss}
        </Text>
      ) : null}
      {wrong.length > 0 && !right && onIdea ? (
        <Pressable
          testID="drill-idea"
          accessibilityRole="button"
          onPress={onIdea}
          style={({ pressed }) => [styles.outline, { borderColor: j.cardBorder }, pressed && styles.pressed]}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonText, { color: j.ink }]}>
            {copy.drillSeeIdea}
          </Text>
        </Pressable>
      ) : null}
      {settled ? (
        <>
          <View style={[styles.why, { backgroundColor: withAlpha(j.gold, 0.1), borderColor: withAlpha(j.gold, 0.45) }]}>
            <Icon name={right ? 'check' : 'info'} color={j.goldText} size={18} />
            <Text testID="drill-why" accessibilityLiveRegion="polite" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, styles.whyText, hasArabic(drill.why) && styles.tallLine, { color: j.ink }]}>
              {'\u200E'}
              {right ? <Text style={{ fontFamily: font.uiSemiBold, color: j.goldText }}>{copy.routePracticeRight} </Text> : null}
              <Sounded text={drill.why} />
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
  untried = 0,
  missed = [],
  onQuestion,
  next,
  onNext,
}: {
  waypointId: string;
  done: boolean;
  /** False when no Learner is known yet, so there is nobody to keep the mark for. */
  canMark?: boolean;
  onDone: () => void;
  onBack: () => void;
  /** Questions not answered yet on this visit. */
  untried?: number;
  /** Questions whose first pick missed, to look at again. */
  missed?: readonly Drill[];
  /** Goes to a question: one that was missed, or the first untried one (null). */
  onQuestion?: (drillId: string | null) => void;
  /** The step after this one, when there is one. */
  next?: Waypoint | null;
  /** Goes on to it, marking this one done first when it can be marked. */
  onNext?: () => void;
}) {
  const j = useJariya();
  const s = sentenceAt(waypointId);
  // Only the rungs that build the sentence show it; the course note belongs to those rungs too.
  const own = hasSentence(waypointId);
  const picture = coverPicture(waypointId);
  const stage = useStageSize(200);
  return (
    <View testID="chapter-finish" style={styles.gap}>
      {picture ? (
        <View style={styles.stageRow}>
          <StarStage use={picture} size={stage} hue={hueOf(waypointId)} hidden />
        </View>
      ) : null}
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
      {untried > 0 && onQuestion ? (
        <View style={[styles.slate, { borderColor: j.cardBorder, backgroundColor: j.bg }]}>
          <Text testID="finish-untried" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.ink }]}>
            {copy.finishUntried(untried)}
          </Text>
          <Pressable
            testID="finish-try"
            accessibilityRole="button"
            onPress={() => onQuestion(null)}
            style={({ pressed }) => [styles.outline, { borderColor: j.gold }, pressed && styles.pressed]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonText, { color: j.ink }]}>
              {copy.finishTry}
            </Text>
          </Pressable>
        </View>
      ) : null}
      {missed.length > 0 && onQuestion ? (
        <View testID="finish-missed" style={styles.options}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.ink }]}>
            {copy.finishMissed}
          </Text>
          {missed.map((d) => (
            <Pressable
              key={d.id}
              testID={`finish-missed-${d.id}`}
              accessibilityRole="button"
              onPress={() => onQuestion(d.id)}
              style={({ pressed }) => [styles.option, { borderColor: j.cardBorder, backgroundColor: j.card }, pressed && styles.pressed]}
            >
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.optionEn, hasArabic(d.why) && styles.tallLine, { color: j.ink }]}>
                {'\u200E'}
                <Sounded text={d.why} />
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {untried === 0 && missed.length === 0 && onQuestion ? (
        <Text testID="finish-all-right" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, styles.center, { color: j.goldText }]}>
          {copy.finishAllRight}
        </Text>
      ) : null}
      {next && onNext ? (
        <Pressable
          testID="chapter-next-step"
          accessibilityRole="button"
          onPress={onNext}
          style={({ pressed }) => [styles.filled, { backgroundColor: j.buttonFill }, pressed && styles.pressed]}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonText, styles.center, { color: j.buttonInk }]}>
            {done || !canMark ? copy.finishNext(next.point) : copy.finishDoneNext(next.point)}
          </Text>
        </Pressable>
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
          style={({ pressed }) => [
            next ? [styles.outline, { borderColor: j.cardBorder }] : [styles.filled, { backgroundColor: j.buttonFill }],
            pressed && styles.pressed,
          ]}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonText, { color: next ? j.ink : j.buttonInk }]}>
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
  coverStage: { alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  // With a picture the number is a small seal at the star's lower corner.
  medalSmall: { position: 'absolute', bottom: -6, end: 6, width: 52, height: 52, borderRadius: 12, borderWidth: 2.5 },
  medalTextSmall: { fontSize: 19, lineHeight: 24 },
  stageRow: { alignItems: 'center' },
  // The line is said by the picture above it: a small turned square makes the slate a speech bubble.
  tail: { position: 'absolute', top: -10, left: '50%', marginLeft: -9, width: 18, height: 18, borderTopWidth: 1.5, borderLeftWidth: 1.5, transform: [{ rotate: '45deg' }] },
  medalUpright: { transform: [{ rotate: '-45deg' }] },
  medalText: { fontFamily: font.display, fontSize: 34, lineHeight: 40 },
  coverTitle: { fontFamily: font.display, fontSize: 28, lineHeight: 34, textAlign: 'center' },
  teach: { flexGrow: 1, minHeight: 220, justifyContent: 'center', paddingVertical: 8, gap: 18, width: '100%', maxWidth: 640, alignSelf: 'center' },
  numeral: { position: 'absolute', bottom: -56, right: -4, fontFamily: AR, fontSize: 120, lineHeight: 246 },
  teachFlow: { ...quranLtr, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end' },
  teachText: { fontFamily: font.uiMedium, fontSize: 19, lineHeight: TEACH_PITCH },
  teachGap: { marginRight: 6 },
  // Arabic runs right to left inside a paragraph that runs left to right.
  teachHold: { flexDirection: 'row', alignItems: 'flex-end', maxWidth: '100%' },
  teachPhrase: { flexDirection: 'row-reverse', flexWrap: 'wrap', columnGap: 7, flexShrink: 1 },
  teachPressed: { opacity: 0.55 },
  teachAr: { fontFamily: AR, fontSize: 25, lineHeight: arLine(25) },
  teachChip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 30, marginBottom: 8, paddingHorizontal: 9, borderRadius: 15, borderWidth: 1, overflow: 'hidden' },
  teachChipGlyph: { height: 28, width: 20 },
  // The pill keeps the upright Kufi face: its short line sits mid-height, so a mark above or below it both fit.
  // Its line is the face's full height, so iOS draws the mark whole; the line is far taller than the pill, so it is
  // laid over the pill and slid until the mark sits in the middle. The baseline is 50.5 below the top of the line.
  teachChipAr: { position: 'absolute', left: -10, right: -10, textAlign: 'center', fontFamily: AR_MARK, fontSize: 39, lineHeight: 75 },
  // The short line is lifted for a mark written under it and lowered for one above, so neither is cut off.
  teachChipLow: { top: -42 },
  teachChipHigh: { top: -24 },
  teachChipName: { fontFamily: font.uiMedium, fontSize: 13, lineHeight: 18, letterSpacing: 0.4 },
  teachSound: { height: 30, marginBottom: 8, paddingHorizontal: 8, borderRadius: 8, borderWidth: 1, justifyContent: 'center' },
  teachSoundText: { fontFamily: font.uiSemiBold, fontSize: 18, lineHeight: 24, letterSpacing: 0.3 },
  inlineSound: { fontFamily: font.uiSemiBold, letterSpacing: 0.3 },
  // Right at the foot of the line: this face's tails and low marks reach 0.8 of its size under the letters,
  // and a higher rule would strike through them.
  teachLine: { position: 'absolute', left: 0, right: 0, bottom: 1, height: 1.5, borderRadius: 1 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' },
  tileSlot: { width: '47%', minWidth: 0, height: 98 },
  tileWide: { width: '100%' },
  tilePress: { flex: 1 },
  tileSpeak: { position: 'absolute', top: 5, left: 5 },
  speakRow: { alignItems: 'center' },
  tile: { borderWidth: 2, borderRadius: 18, alignItems: 'center', justifyContent: 'center', padding: 8 },
  face: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backfaceVisibility: 'hidden' },
  tileAr: { alignSelf: 'stretch', fontFamily: AR, fontSize: 30, lineHeight: arLine(30), textAlign: 'center', writingDirection: 'rtl' },
  tileEn: { fontFamily: font.uiSemiBold, fontSize: 16, lineHeight: 22, textAlign: 'center' },
  // The speaker sits over the top left corner, so the turned side starts below it.
  tileArSnug: { fontSize: 25, lineHeight: arLine(25) },
  tileBack: { paddingTop: 30, paddingHorizontal: 4 },
  tileNote: { fontFamily: font.uiMedium, fontSize: 13, lineHeight: 18 },
  slate: { borderWidth: 1.5, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 12, gap: 10, alignItems: 'stretch' },
  slateTall: { minHeight: 260, justifyContent: 'center', gap: 18 },
  exampleEn: { fontFamily: font.display, fontSize: 18, lineHeight: 25, textAlign: 'center' },
  prompt: { fontFamily: font.uiSemiBold, fontSize: 18, lineHeight: 25 },
  arabic: { fontFamily: AR, fontSize: 34, lineHeight: arLine(34), writingDirection: 'rtl', textAlign: 'center' },
  options: { gap: 8 },
  // An answer is a key to press: its lower edge is thick.
  option: { minHeight: 56, borderWidth: 1.5, borderBottomWidth: 4, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8, justifyContent: 'center' },
  optionRight: { borderWidth: 2.5, borderBottomWidth: 4 },
  // One width all round: iOS draws a dashed edge only then.
  optionWrong: { borderStyle: 'dashed', borderBottomWidth: 1.5, opacity: 0.6 },
  keyDown: { opacity: 0.85, transform: [{ translateY: 2 }] },
  // An Arabic answer's own line already leaves room above and below it.
  optionTight: { paddingVertical: 2 },
  optionAr: { fontFamily: AR, fontSize: 26, lineHeight: arLine(26), writingDirection: 'rtl', textAlign: 'right' },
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
  inlineAr: { fontFamily: AR, fontSize: 22 },
  // A line that holds Arabic is given room for its marks above and below, or the phone cuts them off.
  // The padding is headroom: iOS draws a first line's tall marks into it instead of cutting them at the text's edge.
  tallLine: { lineHeight: TALL_LINE, paddingTop: 4, marginTop: -4, paddingBottom: 6, marginBottom: -6 },
});
