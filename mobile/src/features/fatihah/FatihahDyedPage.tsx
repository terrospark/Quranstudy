import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text as RNText, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useVersesByPage } from '../../api/queries';
import { copy } from '../../copy';
import { blend, withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { useA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { useContentDimensions } from '../../ui/primitives/contentWidth';
import { quranLtr } from '../../ui/quranDirection';
import { fitQcfPageBox, MUSHAF_WORD_GAP_RATIO, mushafInkPad, mushafInkPadY } from '../reader/mushafLayout';
import { QCF_INK_OVERHANG_EM } from '../reader/qcfInkOverhang';
import { useHoldForQcfFont, useQcfPageFont } from '../reader/qcfFont';
import { buildDyedPage, dyeColors, type DyeColors, type DyedWord, type DyeState } from './dyedPage';

const MAX_FONT = 30;
const PAGE_ONE_LINES = 7;
/** The UthmanicHafs fallback is drawn at this share of the page font (see LitMushafPage). */
export const FALLBACK_SCALE = 0.9;
const FALLBACK_FACE = 'UthmanicHafs';
const CARD_PAD = 16;

/** The dye rises up each word of a newly understood ayah, in reading order, then settles. */
export const RISE_MS = 700;
export const RISE_STAGGER_MS = 60;
export const SETTLE_MS = 1200;

interface Props {
  /** Dye state per ayah ("1:3" → done); an empty map draws the plain, undyed page. */
  states: ReadonlyMap<string, DyeState>;
  /** Ayat to dye with the rising animation, once (newly understood since the Learner last looked). */
  fresh?: ReadonlySet<string>;
  /** Called once the fresh ayat have been dyed (or at once, with reduce motion). */
  onDyed?: () => void;
  initialWidth?: number;
}

/**
 * "Shafin Rini": Al-Fātiḥah exactly as the printed Mushaf sets it (KFGQPC QCF V2, page 1). The
 * words are the resist, always in the page's ink and never moved; each understood ayah's ground is
 * dyed indigo. Tap a word for its Quran Foundation meaning.
 */
export function FatihahDyedPage({ states, fresh, onDyed, initialWidth }: Props) {
  const j = useJariya();
  const { reduceMotion } = useA11y();
  const screen = useContentDimensions();
  const verses = useVersesByPage(1);
  const family = useQcfPageFont(1, true);
  const holding = useHoldForQcfFont(1, true);
  const [measured, setMeasured] = useState<number | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  const page = useMemo(() => (verses.data ? buildDyedPage(verses.data) : null), [verses.data]);
  const surface = useMemo(() => blend(j.card, j.bg), [j.card, j.bg]);
  const colors = useMemo(
    () => dyeColors({ ink: j.ink, card: surface, dark: j.dark, highContrast: j.highContrast }),
    [j.ink, surface, j.dark, j.highContrast],
  );

  const width = Math.max(1, measured ?? (initialWidth ?? screen.width - 40) - CARD_PAD * 2);
  const lineCount = page?.lines.length || PAGE_ONE_LINES;
  const fit = fitQcfPageBox({
    pageNumber: 1,
    lines: Array.from({ length: lineCount }, (_, i) => ({ key: String(i), words: 1, centered: true })),
    availableWidth: width,
    maxFontSize: MAX_FONT,
  });
  const blockHeight = lineCount * fit.lineBox + Math.max(0, lineCount - 1) * fit.leading;

  const qcf = Boolean(family && page?.hasGlyphs);
  const ready = page !== null && page.lines.length > 0 && (qcf || !holding);
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    setMeasured((prev) => (prev === w ? prev : w));
  }, []);
  const toggle = useCallback((key: string) => setPicked((prev) => (prev === key ? null : key)), []);

  // Each word's place in its ayah, so the dye rises through an ayah in reading order.
  const order = useMemo(() => {
    const map = new Map<string, number>();
    const seen = new Map<string, number>();
    for (const line of page?.lines ?? []) {
      for (const w of line.words) {
        const n = seen.get(w.verseKey) ?? 0;
        map.set(w.key, n);
        seen.set(w.verseKey, n + 1);
      }
    }
    return map;
  }, [page]);

  const freshKey = fresh ? [...fresh].sort().join(',') : '';
  useEffect(() => {
    if (!ready || !freshKey || !onDyed) return;
    if (reduceMotion) {
      onDyed();
      return;
    }
    const longest = Math.max(0, ...[...order.values()]);
    const t = setTimeout(onDyed, longest * RISE_STAGGER_MS + RISE_MS + SETTLE_MS);
    return () => clearTimeout(t);
    // onDyed is called once per set of fresh ayat.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, freshKey, reduceMotion]);

  const chosen = useMemo(() => {
    if (!picked || !page) return null;
    for (const line of page.lines) for (const w of line.words) if (w.key === picked) return w;
    return null;
  }, [picked, page]);

  const face = qcf ? family! : FALLBACK_FACE;
  const fontSize = qcf ? fit.fontSize : fit.fontSize * FALLBACK_SCALE;
  const padY = mushafInkPadY(fontSize, qcf ? 'qcf' : FALLBACK_FACE);
  const selectedRing = withAlpha(j.accent, 0.9);

  return (
    <View style={[styles.card, { backgroundColor: j.card, borderColor: j.outline }]} testID="dyed-page">
      <Text style={[styles.label, { color: j.soft }]}>{copy.fatihahPageLabel}</Text>
      <View onLayout={onLayout} style={[styles.block, { height: blockHeight }]}>
        {ready
          ? page!.lines.map((line, i) => (
              <View
                key={line.key}
                testID={`dyed-line-${line.lineNumber}`}
                // Drawn right to left, read in the Mushaf's order.
                experimental_accessibilityOrder={line.words.filter((w) => !w.marker).map((w) => `dyed-${w.key}`)}
                style={[
                  styles.line,
                  {
                    height: fit.lineBox,
                    marginBottom: i < page!.lines.length - 1 ? fit.leading : 0,
                    columnGap: qcf ? 0 : fontSize * MUSHAF_WORD_GAP_RATIO,
                  },
                ]}
              >
                {line.words.map((w) => (
                  <DyedWordView
                    key={w.key}
                    word={w}
                    state={states.get(w.verseKey) ?? 'neutral'}
                    rise={fresh?.has(w.verseKey) ?? false}
                    riseDelay={(order.get(w.key) ?? 0) * RISE_STAGGER_MS}
                    reduceMotion={reduceMotion}
                    colors={colors}
                    family={face}
                    glyph={qcf ? w.glyph! : w.text}
                    fontSize={fontSize}
                    lineBox={fit.lineBox}
                    padX={mushafInkPad(fontSize, qcf && w.glyph ? QCF_INK_OVERHANG_EM[`1|${w.glyph}`] ?? 0 : 0)}
                    padTop={padY.top}
                    padBottom={padY.bottom}
                    ink={j.ink}
                    selected={picked === w.key}
                    selectedRing={selectedRing}
                    onPick={toggle}
                  />
                ))}
              </View>
            ))
          : verses.isError && !verses.data
            ? (
                <View style={styles.failed}>
                  <Text style={[styles.unavailable, { color: j.soft }]}>{copy.fatihahPageUnavailable}</Text>
                  <ActionButton label={copy.retry} variant="tinted" onPress={() => void verses.refetch()} />
                </View>
              )
            : <Skeleton lines={lineCount} lineBox={fit.lineBox} leading={fit.leading} colour={withAlpha(j.ink, 0.07)} />}
      </View>

      <View style={styles.caption} accessibilityLiveRegion="polite">
        {chosen ? (
          <Text style={[styles.gloss, { color: j.ink }]} numberOfLines={2} testID="dyed-gloss">
            {chosen.gloss ?? chosen.arabic}
          </Text>
        ) : (
          <Text style={[styles.hint, { color: j.soft }]}>{copy.fatihahPageHint}</Text>
        )}
      </View>
    </View>
  );
}

interface WordProps {
  word: DyedWord;
  state: DyeState;
  rise: boolean;
  riseDelay: number;
  reduceMotion: boolean;
  colors: DyeColors;
  family: string;
  glyph: string;
  fontSize: number;
  lineBox: number;
  padX: number;
  padTop: number;
  padBottom: number;
  ink: string;
  selected: boolean;
  selectedRing: string;
  onPick: (key: string) => void;
}

const DyedWordView = memo(function DyedWordView({
  word,
  state,
  rise,
  riseDelay,
  reduceMotion,
  colors,
  family,
  glyph,
  fontSize,
  lineBox,
  padX,
  padTop,
  padBottom,
  ink,
  selected,
  selectedRing,
  onPick,
}: WordProps) {
  const text = (
    <RNText
      accessibilityLanguage="ar"
      allowFontScaling={false}
      testID={word.marker ? undefined : `dyed-ink-${word.location}`}
      style={[
        styles.arabic,
        {
          fontFamily: family,
          fontSize,
          lineHeight: lineBox,
          // The resist: the Quran text is always in the page's ink, whatever the dye behind it.
          color: ink,
          paddingHorizontal: padX,
          marginHorizontal: -padX,
          paddingTop: padTop,
          marginTop: -padTop,
          paddingBottom: padBottom,
          marginBottom: -padBottom,
        },
      ]}
    >
      {glyph}
    </RNText>
  );
  const ground = (
    <DyeGround state={state} rise={rise} delay={riseDelay} reduceMotion={reduceMotion} colors={colors} testID={`dye-${word.key}`} />
  );
  if (word.marker) {
    return (
      <View style={styles.word} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {ground}
        {text}
      </View>
    );
  }
  return (
    <Pressable
      onPress={() => onPick(word.key)}
      accessibilityRole="button"
      accessibilityLabel={[word.arabic, word.gloss].filter(Boolean).join('. ')}
      accessibilityState={{ selected }}
      hitSlop={{ top: 4, bottom: 4 }}
      style={styles.word}
      testID={`dyed-word-${word.location}`}
      nativeID={`dyed-${word.key}`}
    >
      {ground}
      {text}
      {/* Drawn over the word, not around it, so picking a word never shifts the printed line. */}
      {selected ? <View pointerEvents="none" style={[styles.ring, { borderColor: selectedRing }]} /> : null}
    </Pressable>
  );
});

interface GroundProps {
  state: DyeState;
  rise: boolean;
  delay: number;
  reduceMotion: boolean;
  colors: DyeColors;
  testID?: string;
}

/**
 * The dye behind one word. Done: settled indigo; a newly done ayah rises from the foot of the line
 * as wet green dye and settles to indigo. Current: a faint ground that slowly breathes. Reduce
 * motion: every state is drawn still, at its final colour.
 */
function DyeGround({ state, rise, delay, reduceMotion, colors, testID }: GroundProps) {
  const animateRise = state === 'done' && rise && !reduceMotion;
  const breathe = state === 'current' && !reduceMotion;
  const height = useSharedValue(animateRise ? 0 : 1);
  const settle = useSharedValue(animateRise ? 0 : 1);
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (animateRise) {
      height.value = 0;
      settle.value = 0;
      height.value = withDelay(delay, withTiming(1, { duration: RISE_MS }));
      settle.value = withDelay(delay + RISE_MS, withTiming(1, { duration: SETTLE_MS }));
    } else {
      height.value = 1;
      settle.value = 1;
    }
  }, [animateRise, delay, height, settle]);

  useEffect(() => {
    pulse.value = breathe
      ? withRepeat(withSequence(withTiming(0.55, { duration: 1200 }), withTiming(1, { duration: 1200 })), -1, false)
      : 1;
  }, [breathe, pulse]);

  const wet = colors.wet;
  const done = colors.done;
  const animated = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(settle.value, [0, 1], [wet, done]),
    transform: [{ scaleY: height.value }],
  }));
  const breathing = useAnimatedStyle(() => ({ opacity: pulse.value }));

  if (state === 'done') {
    return animateRise ? (
      <Animated.View pointerEvents="none" testID={testID} style={[styles.ground, styles.fromFoot, animated]} />
    ) : (
      <View pointerEvents="none" testID={testID} style={[styles.ground, { backgroundColor: done }]} />
    );
  }
  if (state === 'current') {
    return (
      <Animated.View
        pointerEvents="none"
        testID={testID}
        style={[styles.ground, { backgroundColor: colors.current }, breathe ? breathing : null]}
      />
    );
  }
  return null;
}

function Skeleton({ lines, lineBox, leading, colour }: { lines: number; lineBox: number; leading: number; colour: string }) {
  const widths = [0.62, 0.64, 0.87, 0.8, 0.98, 0.69, 0.37];
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="dyed-skeleton">
      {Array.from({ length: lines }, (_, i) => (
        <View key={i} style={{ height: lineBox, marginBottom: i < lines - 1 ? leading : 0, justifyContent: 'center', alignItems: 'center' }}>
          <View style={{ width: `${(widths[i] ?? 0.8) * 100}%`, height: lineBox * 0.36, borderRadius: lineBox, backgroundColor: colour }} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 28, borderWidth: StyleSheet.hairlineWidth, padding: CARD_PAD, gap: 12 },
  label: { fontFamily: font.uiSemiBold, fontSize: 12, letterSpacing: 0.6, textTransform: 'uppercase', textAlign: 'center' },
  block: { width: '100%', overflow: 'visible' },
  line: {
    ...quranLtr,
    width: '100%',
    flexDirection: 'row-reverse',
    flexWrap: 'nowrap',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  word: { flexShrink: 0 },
  ring: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderWidth: 2, borderRadius: 4 },
  ground: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  fromFoot: { transformOrigin: 'bottom' },
  arabic: { textAlign: 'center', writingDirection: 'rtl', includeFontPadding: true },
  failed: { gap: 12, marginTop: 16 },
  unavailable: { fontFamily: font.ui, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  caption: { minHeight: 52, alignItems: 'center', justifyContent: 'center' },
  gloss: { fontFamily: font.display, fontSize: 19, lineHeight: 24, textAlign: 'center' },
  hint: { fontFamily: font.ui, fontSize: 14, lineHeight: 20, textAlign: 'center' },
});
