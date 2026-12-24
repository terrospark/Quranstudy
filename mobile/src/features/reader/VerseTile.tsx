import { openAyah, openWord } from './ayahActions';
import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { PixelRatio, Platform, Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import Animated, { useAnimatedProps } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import type { Verse, Word } from '../../api/types';
import { useAyahRoots } from '../../api/roots';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { readerWords } from './text/readerWords';
import { haptics } from '../../haptics';
import { usePlayback } from '../../state/playback';
import { useJariya } from '../../theme/theme';
import type { Jariya } from '../../theme/palettes';
import { measureAndReport, type Measurable } from './follow';
import { wordGeometry, type WordGeometry } from './geometry';
import { useReaderSettings, type Script } from './readerSettings';
import { threadTint, useRootThread, useThreadedLocations } from './rootThread';
import { blend, contrast, withAlpha } from '../../theme/contrast';
import { statusInk } from '../../theme/status';
import { arabicFace, wordText } from './script';
import { MushafFaceGroup, ROW_HOLD_MS } from './MushafFace';
import { studyGlyphWanted, useStudyGlyph, type StudyGlyphSettings } from './studyGlyph';
import { nastaliqText } from './MushafLines';
import { parseTajweed, tajweedColour } from './tajweed';
import { useReaderAppearance, useReaderInks } from './appearance';
import { markStyle } from './highlight';
import { tajweedGround, tileWordBackground, useWordPalette, type Highlight } from './wordPaint';
import { AnimatedGlowText, glowInkBox, glowInkPad, glowTextStyle } from './glowText';
import { useAyahPosition, useIsDimmed, useIsNearPosition } from './recitation';
import { useUserHighlights } from './userHighlights';
import { useVoiceWordSelection } from './voiceWordSelection';
import { useMushafHighlights, type MushafHighlightColour } from './mushafHighlights';
import { useBookmarks } from '../../state/bookmarks';
import { Icon } from '../../ui/icons';
import { useEasedProgress } from '../../ui/ProgressLine';
import { AyahStudy } from '../tafsir/AyahStudy';
import { MAX_FONT_SCALE, numeric } from '../../theme/type';
import { hintDid } from '../hints/store';
import { quranLtr } from '../../ui/quranDirection';

const WEB = Platform.OS === 'web';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const RING_SIZE = 30;
const RING_STROKE = 2.5;
const RING_R = (RING_SIZE - RING_STROKE) / 2;
const RING_C = 2 * Math.PI * RING_R;

/** How an ayah stands in today's daily portion. */
export type DailyPortionMark = 'none' | 'todo' | 'done';

/** Eastern Arabic-Indic digits for the ayah marker. */
export const arabicIndic = (n: number) =>
  String(n).replace(/\d/g, (d) => String.fromCharCode(0x0660 + Number(d)));

/** Translation text can carry footnote markup such as `<sup foot_note=1>1</sup>`; hide it. */
export const translationForDisplay = (html: string) =>
  html.replace(/<sup[^>]*>[\s\S]*?<\/sup>/g, '').replace(/<[^>]+>/g, '');

const fadeStyle = (backgroundColor: string, fadeMs: number) => ({
  backgroundColor,
  transitionProperty: 'backgroundColor' as const,
  transitionDuration: fadeMs,
});


interface WordCellProps {
  word: Word;
  verseKey: string;
  active: boolean;
  /** The word's ayah is playing: its letters keep a fading glow ready. */
  live: boolean;
  /** One per ayah (and the same object across renders), so a tick re-renders only the words it changes. */
  g: WordGeometry;
  fadeMs: number;
  hl: Highlight;
  /** Set when the reader marked this word by hand: the glass-glow look. */
  mark?: ReturnType<typeof markStyle>['word'];
  known: boolean;
  /** Shares a root with the word the learner touched. */
  threaded: boolean;
}

/**
 * Memoised with stable props: a recitation tick changes `active` on two cells (the word that stops
 * and the one that starts), and only those two re-render, not every word of a long ayah.
 */
const WordCell = memo(function WordCell({ word, verseKey, active, live, g, fadeMs, hl, known, threaded, mark }: WordCellProps) {
  // Settings and inks come from the reader itself, so the props above are only what tells one word from another.
  const { script, tajweed, mushafGlyphs, readerStyle, highlightStyle, showWordMeanings: showGloss, showTransliteration, recallMode, recallHide, pronounceOnTap } = useReaderAppearance();
  const { text: textColor, muted: mutedColor, accent: soundColor, background: readerBackground } = useReaderInks();
  const j = useJariya();
  // Only a lit word asks whether it is the touched one, so a touch that lights nothing re-renders no cell.
  const threadOrigin = useRootThread((s) => threaded && s.loc === word.location);
  const opened = useRootThread((s) => s.loc === word.location);
  const voiceSelected = useVoiceWordSelection((state) => state.location === word.location);
  const highlighted = active || voiceSelected;
  // Glow letters need room for the halo; words of the playing ayah stay Animated so it fades.
  const glowing = highlightStyle === 'glow';
  const ArabicText = glowing && live ? AnimatedGlowText : Text;
  const face = arabicFace(script);
  // The printed Mushaf's own glyph for this word, once its page font is on the phone.
  const glyph = useStudyGlyph(word, { script, tajweed, mushafGlyphs });
  const segments = useMemo(
    () => (tajweed && (script === 'uthmani' || script === 'naskh') && word.textTajweed ? parseTajweed(word.textTajweed) : null),
    [tajweed, script, word.textTajweed],
  );
  const [revealed, setRevealed] = useState(false);
  const [trackedLoc, setTrackedLoc] = useState(word.location);
  const [trackedRecall, setTrackedRecall] = useState(recallMode);
  if (trackedLoc !== word.location || trackedRecall !== recallMode) {
    setTrackedLoc(word.location);
    setTrackedRecall(recallMode);
    if (revealed) setRevealed(false);
  }
  const [tappedPulse, setTappedPulse] = useState(false);
  const pulseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (pulseTimer.current) clearTimeout(pulseTimer.current);
  }, []);

  // When the recitation reaches this word, tell the reader where it is on screen so the text can
  // follow it inside a long ayah. Only the recited word measures; nothing else pays for this.
  const cell = useRef<Measurable>(null);
  useEffect(() => {
    if (active) measureAndReport(cell);
  }, [active]);
  const triggerPulse = () => {
    setTappedPulse(true);
    if (pulseTimer.current) clearTimeout(pulseTimer.current);
    pulseTimer.current = setTimeout(() => setTappedPulse(false), 450);
  };
  const onPress = () => {
    hintDid('reader.ayah');
    if (recallMode && !revealed) {
      setRevealed(true);
      void haptics.tick();
      if (word.audioUrl) void usePlayer.getState().playWord(word.audioUrl);
      triggerPulse();
      return;
    }
    if (pronounceOnTap) {
      void haptics.tick();
      if (word.audioUrl) void usePlayer.getState().playWord(word.audioUrl);
      triggerPulse();
      return;
    }
    if (word.audioUrl) void usePlayer.getState().playWord(word.audioUrl);
    // The first tap plays the word and opens it below the ayah; a tap on the open word goes deeper.
    if (useRootThread.getState().loc === word.location) {
      openWord(word.location);
      return;
    }
    void haptics.tick();
    useRootThread.getState().touch(word.location);
  };
  const onLongPress = () => {
    hintDid('reader.ayah');
    if (pronounceOnTap) {
      openWord(word.location);
      return;
    }
    openAyah(verseKey);
  };
  const masked = recallMode && !revealed;
  const maskGloss = masked && recallHide !== 'arabic';
  // Hiding the Arabic also hides its sound in Latin letters, which would give the word away.
  const maskArabic = masked && recallHide === 'arabic';
  const cellBg = tileWordBackground(hl, {
    lit: highlighted || tappedPulse,
    threadTint: threaded ? threadTint(j, readerBackground, threadOrigin) : null,
    known,
  });
  // Words stand open on the page (Study's `.wd` cell); only a known word keeps a green outline. The dot is the
  // 3:1 cue, so its green is chosen against the fill of this cell (known tint, root thread or the lit word).
  const knownInk = known ? statusInk('memorized', cellGround(cellBg, blend(readerBackground, j.bg)), 3) : null;
  const cellBorder = knownInk ? withAlpha(knownInk, 0.32) : 'transparent';

  return (
    <Pressable
      ref={cell as never}
      accessibilityRole="button"
      accessibilityLabel={`${maskArabic ? copy.recallTapWord : word.transliteration.text}: ${maskGloss ? copy.recallTapMeaning : word.translation.text}${known ? `, ${copy.knownWord}` : ''}`}
      accessibilityHint={opened && !recallMode && !pronounceOnTap ? copy.wordTapAgain : threaded && !threadOrigin ? copy.rootThreadHint : undefined}
      unstable_pressDelay={60}
      onPress={(event) => { event.stopPropagation(); onPress(); }}
      onLongPress={(event) => { event.stopPropagation(); onLongPress(); }}
      style={({ pressed }) => [
        mark ? [styles.markedWord, mark] : undefined,
        pressed ? styles.wordPressed : undefined,
      ]}
    >
      {/* A plain view: a colour transition on every word made scrolling stutter. */}
      <View
        testID={`word-${word.location}`}
        style={[styles.word, { height: g.cellHeight, backgroundColor: cellBg, borderColor: cellBorder }]}
      >
        {maskArabic ? (
          <View
            testID={`recall-arabic-mask-${word.location}`}
            style={[styles.recallMask, styles.recallArabicMask, { backgroundColor: withAlpha(mutedColor, 0.1), height: g.arabicLine - 8 }]}
          >
            <Text maxFontSizeMultiplier={1} style={[styles.recallMaskText, { color: mutedColor }]}>
              ••••
            </Text>
          </View>
        ) : (
        <ArabicText
          accessibilityLanguage="ar"
          // A page-font glyph is a private code, so a screen reader is given the word's own letters.
          accessibilityLabel={glyph ? wordText(word, script) : undefined}
          // Font size and cell height are computed together in wordGeometry.
          allowFontScaling={false}
          // In a browser, numberOfLines becomes overflow: hidden + an ellipsis, and the vowel marks
          // that overhang a word's advance width turn every such word into "…". One word never wraps.
          numberOfLines={WEB ? undefined : 1}
          style={[
            styles.arabic,
            WEB && styles.arabicWeb,
            { fontFamily: glyph?.family ?? face.family, fontSize: g.arabicFont, lineHeight: g.arabicLine, height: g.arabicLine },
            glowing ? [glowInkBox(glowInkPad(hl.glow)), glowTextStyle(hl.glow, { lit: highlighted, live, ink: textColor, fadeMs })] : { color: textColor },
            // Its place only, until the ayah's one face is known: a word never changes face on screen.
            glyph?.waiting && styles.arabicWaiting,
          ]}
        >
          {glyph?.text
            ? glyph.text
            : segments
            ? segments.map((segment, i) => {
                const { background: effectiveBg, mix: glowMix } = tajweedGround(readerBackground, {
                  fill: highlighted ? hl.word : mark?.backgroundColor,
                  lit: highlighted,
                  marked: Boolean(mark),
                });
                return (
                  <Text
                    key={`${i}-${segment.text}`}
                    accessibilityLanguage="ar"
                    style={segment.rule ? {
                      color: tajweedColour(segment.rule, readerStyle, effectiveBg, hl.glow.color, glowMix),
                    } : undefined}
                  >
                    {segment.text}
                  </Text>
                );
              })
            : (script === 'indopak' ? nastaliqText(wordText(word, script)) : wordText(word, script))}
        </ArabicText>
        )}
        {showTransliteration && !maskArabic && word.transliteration.text !== '' && (
          <Text
            maxFontSizeMultiplier={1}
            numberOfLines={1}
            style={[
              styles.translit,
              { maxWidth: g.glossMaxWidth, fontSize: g.translitFont, lineHeight: g.translitLine, height: g.translitLine, color: highlighted ? hl.accent : soundColor },
            ]}
          >
            {word.transliteration.text}
          </Text>
        )}
        {showGloss && (
          maskGloss ? (
            <View
              testID={`recall-mask-${word.location}`}
              style={[styles.recallMask, { backgroundColor: withAlpha(mutedColor, 0.1), height: g.glossLine * g.glossLines }]}
            >
              <Text maxFontSizeMultiplier={1} style={[styles.recallMaskText, { color: mutedColor }]}>
                ••••
              </Text>
            </View>
          ) : (
            <Text
              // Gloss font and line height are manually matched to the cell geometry.
              maxFontSizeMultiplier={1}
              numberOfLines={g.glossLines}
              style={[
                styles.gloss,
                { maxWidth: g.glossMaxWidth, fontSize: g.glossFont, lineHeight: g.glossLine, height: g.glossLine * g.glossLines, color: highlighted ? textColor : mutedColor },
              ]}
            >
              {word.translation.text}
            </Text>
          )
        )}
        {knownInk ? <View testID={`known-dot-${word.location}`} pointerEvents="none" accessible={false} style={[styles.knownDot, { backgroundColor: knownInk }]} /> : null}
      </View>
    </Pressable>
  );
});

/** The ayah badge's ring filling with each repeat; only the ring moves, never the text. */
function RepeatRing({ verseKey, fraction, track, color }: { verseKey: string; fraction: number; track: string; color: string }) {
  const progress = useEasedProgress(fraction);
  const arc = useAnimatedProps(() => ({ strokeDashoffset: RING_C * (1 - progress.value) }));
  const c = RING_SIZE / 2;
  return (
    <Svg testID={`repeat-ring-${verseKey}`} width={RING_SIZE} height={RING_SIZE} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Circle cx={c} cy={c} r={RING_R} stroke={track} strokeWidth={RING_STROKE} fill="none" />
      <AnimatedCircle
        cx={c}
        cy={c}
        r={RING_R}
        stroke={color}
        strokeWidth={RING_STROKE}
        strokeLinecap="round"
        fill="none"
        strokeDasharray={`${RING_C} ${RING_C}`}
        rotation={-90}
        origin={`${c}, ${c}`}
        animatedProps={arc}
      />
    </Svg>
  );
}

interface VerseTileProps {
  verse: Verse;
  dailyPortion: DailyPortionMark;
  /** HIGHLIGHT_MS, or 0 under Reduce Motion. */
  fadeMs: number;
  /** Marks a portion ayah done (the check beside the ring). Keep it stable for memo. */
  onMarkDone: (verseKey: string) => void;
  /** Whose repeat setting the ring counts against. */
  learnerId?: string | null;
  /** Mastered lemmas for the visible chapter; omitted outside the Reader. */
  knownLemmas?: ReadonlySet<string>;
  /** One-tap play/pause from this ayah. */
  onPlayAyah?: (verseKey: string) => void;
}

/** One ayah: a right-to-left wrap of word cells, the ayah ring and the translation. */
export const VerseTile = memo(function VerseTile({
  verse,
  dailyPortion,
  fadeMs,
  onMarkDone,
  learnerId = null,
  knownLemmas,
  onPlayAyah,
}: VerseTileProps) {
  // The tile reads the Learner's reader settings itself; callers pass only what identifies the ayah.
  const {
    fontScale, translationScale, script, tajweed, mushafGlyphs, readerStyle, highlightStyle,
    showTranslation, showWordMeanings, showTransliteration,
  } = useReaderAppearance();
  const glyphSettings = { script, tajweed, mushafGlyphs };
  const j = useJariya();
  const inks = useReaderInks();
  const readerColors = inks;
  const wordTextColor = inks.text;
  const glossMutedColor = inks.muted;
  // Stable across renders, so the memoised word cells keep the same props.
  const { hl, mark, markStyles } = useWordPalette('tile', readerStyle, highlightStyle);
  // A primitive, so only tiles whose own marks change re-render.
  const markedKey = useUserHighlights((s) => s.words.filter((l) => l.startsWith(`${verse.verseKey}:`)).join(','));
  const markedWords = useMemo(
    () => (markedKey ? new Set(markedKey.split(',')) : NO_KNOWN_LOCATIONS),
    [markedKey],
  );
  const mushafWordsKey = useMushafHighlights((s) => {
    const prefix = `${verse.verseKey}:`;
    let out = '';
    for (const loc in s.words) {
      if (loc.startsWith(prefix)) {
        out += `${out ? ',' : ''}${loc}=${s.words[loc]}`;
      }
    }
    return out;
  });
  const mushafWordColours = useMemo(() => {
    if (!mushafWordsKey) return EMPTY_MUSHAF_MAP;
    const map = new Map<string, MushafHighlightColour>();
    for (const pair of mushafWordsKey.split(',')) {
      const [loc, col] = pair.split('=');
      if (loc && col) map.set(loc, col as MushafHighlightColour);
    }
    return map;
  }, [mushafWordsKey]);
  const mushafWordMarks = mushafWordsKey ? markStyles : null;
  const userAyahMarked = useUserHighlights((s) => s.ayahs.includes(verse.verseKey));
  const mushafAyahColour = useMushafHighlights((s) => s.ayahs[verse.verseKey]);
  const hifzMemoStatus = useBookmarks((s) => s.memos[verse.verseKey] ?? 'new');
  const ayahMarked = userAyahMarked || Boolean(mushafAyahColour);
  const ayahMarkBand = useMemo(
    () => (mushafAyahColour ? markStyle(j, readerStyle, mushafAyahColour).band : mark.band),
    [j, mark.band, mushafAyahColour, readerStyle],
  );
  const systemScale = PixelRatio.getFontScale();
  const g = useMemo(
    () => wordGeometry(fontScale, systemScale, script, showWordMeanings, translationScale, showTransliteration),
    [fontScale, systemScale, script, showWordMeanings, translationScale, showTransliteration],
  );
  const words = useMemo(() => verse.words.filter((w) => w.charType === 'word'), [verse.words]);
  // In glow mode, the words of the recited ayah and its neighbours stay ready to fade in and out.
  const glowLive = useIsNearPosition(verse.verseKey, highlightStyle === 'glow');
  const threadedLocations = useThreadedLocations(verse.verseKey);
  const renderWords = (knownLocations: ReadonlySet<string>) => words.map((w) => {
    const mushafCol = mushafWordColours.get(w.location);
    const wordMark = mushafCol && mushafWordMarks
      ? mushafWordMarks[mushafCol]
      : markedWords.has(w.location)
        ? mark.word
        : undefined;
    return (
      <WordCell
        key={w.location}
        word={w}
        verseKey={verse.verseKey}
        active={w.position === word}
        live={glowLive}
        g={g}
        fadeMs={fadeMs}
        hl={hl}
        known={knownLocations.has(w.location)}
        threaded={threadedLocations.has(w.location)}
        mark={wordMark}
      />
    );
  });
  const translations = useMemo(
    () => verse.translations.map((t) => ({ id: t.resourceId, text: translationForDisplay(t.text) })),
    [verse.translations],
  );
  // Only this ayah's slice of the player, so a word change re-renders the playing tile alone.
  const { here: active, playing: activePlaying, word, ayahRep } = useAyahPosition(verse.verseKey);
  // Primitive and 1 for every tile but the playing one, so a prefs change re-renders that tile alone.
  const repeatAyah = usePlayback((s) => (active ? s.prefsFor(learnerId).repeatAyah : 1));
  const repeating = active && repeatAyah > 1 && ayahRep > 0;
  const ringColor = active ? readerColors.accent : readerStyle === 'classic' ? j.muted : readerColors.text;

  const cardBorderColor = active
    ? withAlpha(hl.accent, 0.45)
    : ayahMarked
      ? ayahMarkBand.borderColor
      : readerStyle === 'classic'
        ? j.glassEdge
        : withAlpha(readerColors.text, 0.14);

  // Keep a stable Animated.View container so toggling `active` between ayahs never unmounts
  // the memoized WordCell subtree, while only attaching a CSS transition to the active tile.
  const bandDynamicStyle = active && fadeMs > 0 ? fadeStyle(hl.band, fadeMs) : { backgroundColor: active ? hl.band : hl.clear };

  // The badge's green or amber, judged on its own 14% pill over the page, or over the band when the ayah is playing or marked.
  const hifzPage = blend(inks.background, j.bg);
  const hifzBadgeInk = statusInk(
    hifzMemoStatus === 'memorized' ? 'memorized' : 'learning',
    [hifzPage, ...(active ? [cellGround(hl.band, hifzPage)] : []), ...(ayahMarked ? [cellGround(ayahMarkBand.backgroundColor, hifzPage)] : [])],
    4.5,
    0.14,
  );

  const dimmed = useIsDimmed(verse.verseKey, useReaderSettings((s) => s.dimWhilePlaying));

  return (
    <View testID={`tile-${verse.verseKey}`} style={dimmed ? styles.tileDim : styles.tile}>
      <View style={[styles.cardShell, { borderColor: cardBorderColor }]}>
        <Animated.View
          testID={`band-${verse.verseKey}`}
          style={[
            styles.band,
            ayahMarked ? [styles.markedBand, ayahMarkBand] : null,
            bandDynamicStyle,
          ]}
        >
          {/* The key row: the ayah key, its Hifz stage, and play. */}
          <View style={styles.ayahHeader}>
            <View style={styles.ayahHeaderLeft}>
              {/* The ayah's key: its actions (tafsir, notes, bookmark, share, words and roots, colour). */}
              <Pressable
                testID={`ayah-key-${verse.verseKey}`}
                accessibilityRole="button"
                accessibilityLabel={readerWords('moreActions', { key: verse.verseKey })}
                onPress={(event) => {
                  event.stopPropagation();
                  void haptics.select();
                  openAyah(verse.verseKey);
                }}
                style={({ pressed }) => [styles.keyButton, pressed && styles.keyPressed]}
              >
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.keyText, { color: readerColors.accent }]}>
                  {verse.verseKey}
                </Text>
              </Pressable>
              {hifzMemoStatus !== 'new' && (
                <Pressable
                  testID={`hifz-badge-${verse.verseKey}`}
                  hitSlop={{ top: 12, bottom: 12, left: 4, right: 4 }}
                  accessibilityRole="button"
                  accessibilityLabel={copy.hifzStatus(hifzMemoStatus)}
                  onPress={(event) => {
                    event.stopPropagation();
                    openAyah(verse.verseKey);
                  }}
                  style={[
                    styles.hifzStatusBadge,
                    {
                      backgroundColor: withAlpha(hifzBadgeInk, 0.14),
                      borderColor: withAlpha(hifzBadgeInk, 0.35),
                    },
                  ]}
                >
                  <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                      styles.hifzStatusBadgeText,
                      { color: hifzBadgeInk },
                    ]}
                  >
                    {copy.hifzStageChip(hifzMemoStatus)}
                  </Text>
                </Pressable>
              )}
            </View>
            <View style={styles.quickActions}>
              {onPlayAyah && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={activePlaying ? readerWords('pauseAyah', { key: verse.verseKey }) : readerWords('playAyah', { key: verse.verseKey })}
                  onPress={(event) => {
                    event.stopPropagation();
                    onPlayAyah(verse.verseKey);
                  }}
                  style={[
                    styles.quickActionHit,
                    { backgroundColor: activePlaying ? withAlpha(hl.accent, 0.16) : withAlpha(wordTextColor, 0.05) },
                  ]}
                >
                  <Icon name={activePlaying ? 'pause' : 'play'} size={13} color={activePlaying ? hl.accent : glossMutedColor} />
                </Pressable>
              )}
            </View>
          </View>

          <View style={styles.wrap}>
          <MushafFaceGroup words={words} showing={verse.verseKey} wait={ROW_HOLD_MS} enabled={words.some((w) => studyGlyphWanted(w, glyphSettings))}>
          {knownLemmas && knownLemmas.size > 0 ? (
            <KnownWordLocations verseKey={verse.verseKey} totalWords={words.length} knownLemmas={knownLemmas} render={renderWords} />
          ) : renderWords(NO_KNOWN_LOCATIONS)}
          </MushafFaceGroup>
          <View style={styles.marker}>
            <Pressable
              testID={`ring-${verse.verseKey}`}
              accessibilityRole="button"
              accessibilityLabel={readerWords('ayahActions', { n: verse.verseNumber })}
              onPress={(event) => { event.stopPropagation(); openAyah(verse.verseKey); }}
              style={styles.ringHit}
            >
              <View testID={`ring-view-${verse.verseKey}`} style={[styles.ring, repeating ? styles.ringBare : { borderColor: ringColor }]}>
                {repeating && (
                  <RepeatRing
                    verseKey={verse.verseKey}
                    fraction={Math.min(ayahRep, repeatAyah) / repeatAyah}
                    track={readerColors.ringTrack}
                    color={readerColors.accent}
                  />
                )}
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.ringText, { color: ringColor }]}>
                  {arabicIndic(verse.verseNumber)}
                </Text>
              </View>
            </Pressable>
            {repeating && (
              <View
                accessible
                accessibilityLabel={copy.repeatRingLabel(verse.verseNumber, ayahRep, repeatAyah)}
                style={styles.repeat}
              >
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.repeatText, { color: j.soft }]}>
                  {copy.repeatOf(ayahRep, repeatAyah)}
                </Text>
              </View>
            )}
            {dailyPortion === 'done' && (
              <View accessible accessibilityLabel={readerWords('ayahDone', { n: verse.verseNumber })} style={styles.checkHit}>
                <Icon name="check" size={20} color={readerColors.accent} />
              </View>
            )}
            {dailyPortion === 'todo' && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={readerWords('markAyahDone', { n: verse.verseNumber })}
                onPress={(event) => { event.stopPropagation(); onMarkDone(verse.verseKey); }}
                style={styles.checkHit}
              >
                <Icon name="check" size={20} color={j.muted} />
              </Pressable>
            )}
          </View>
        </View>
          <WordFocus
            verseKey={verse.verseKey}
            words={words}
            script={script}
            glyphSettings={glyphSettings}
            textColor={wordTextColor}
            mutedColor={glossMutedColor}
            accent={readerColors.accent}
            fontScale={fontScale}
            translationScale={translationScale}
          />
          {showTranslation && (
            <AyahStudy
              verseKey={verse.verseKey}
              words={words}
              script={script}
              translations={translations}
              translationScale={translationScale}
              readerStyle={readerStyle}
            />
          )}
        </Animated.View>
      </View>
      <View style={[styles.divider, { backgroundColor: 'transparent' }]} />
    </View>
  );
});

const NO_KNOWN_LOCATIONS: ReadonlySet<string> = new Set();
const EMPTY_MUSHAF_MAP: ReadonlyMap<string, MushafHighlightColour> = new Map();

/**
 * The word the learner tapped, opened under its ayah: the word large, how it sounds, and what it
 * means, with the way into its root and grammar. One word is open at a time across the reader.
 */
function WordFocus({ verseKey, words, script, glyphSettings, textColor, mutedColor, accent, fontScale, translationScale }: {
  verseKey: string;
  words: Word[];
  script: Script;
  glyphSettings: StudyGlyphSettings;
  textColor: string;
  mutedColor: string;
  accent: string;
  fontScale: number;
  translationScale: number;
}) {
  const loc = useRootThread((s) => (s.loc?.startsWith(`${verseKey}:`) ? s.loc : null));
  const word = loc ? words.find((w) => w.location === loc) : undefined;
  const glyph = useStudyGlyph(word, glyphSettings, ROW_HOLD_MS);
  if (!word) return null;
  const face = arabicFace(script);
  const letters = script === 'indopak' ? nastaliqText(wordText(word, script)) : wordText(word, script);
  const arabic = glyph?.text ?? letters;
  const arabicSize = 40 * Math.min(Math.max(fontScale, 0.85), 1.4) * face.sizeFactor;
  const t = Math.min(Math.max(translationScale, 0.75), 1.6);
  const sound = word.transliteration?.text;
  const meaning = word.translation?.text;
  return (
    <View testID={`word-focus-${verseKey}`} accessibilityLiveRegion="polite" style={[styles.focus, { backgroundColor: withAlpha(accent, 0.07) }]}>
      <View style={styles.focusText}>
        {!!meaning && (
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.focusMeaning, { color: textColor, fontSize: 20 * t, lineHeight: 26 * t }]}>
            {meaning}
          </Text>
        )}
        {!!sound && (
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.focusSound, { color: accent, fontSize: 15 * t, lineHeight: 21 * t }]}>
            {sound}
          </Text>
        )}
        <View style={styles.focusActions}>
          {!!word.audioUrl && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.wordPathPlay}
              hitSlop={8}
              onPress={() => void usePlayer.getState().playWord(word.audioUrl!)}
              style={[styles.focusButton, { borderColor: withAlpha(accent, 0.35) }]}
            >
              <Icon name="sound" size={18} color={accent} />
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.wordMoreLabel(sound || letters)}
            onPress={() => openWord(word.location)}
            style={[styles.focusMore, { backgroundColor: accent }]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.focusMoreText, { color: readableOn(accent) }]}>{copy.wordMore}</Text>
          </Pressable>
        </View>
      </View>
      <Text
        allowFontScaling={false}
        accessibilityLanguage="ar"
        accessibilityLabel={glyph ? letters : undefined}
        style={{ fontFamily: glyph?.family ?? face.family, fontSize: arabicSize, lineHeight: arabicSize * face.lineRatio, color: glyph?.waiting ? 'transparent' : textColor, writingDirection: 'rtl' }}
      >
        {arabic}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.wordFocusClose}
        hitSlop={10}
        onPress={() => useRootThread.getState().clear()}
        style={styles.focusClose}
      >
        <Icon name="close" size={16} color={mutedColor} />
      </Pressable>
    </View>
  );
}

/** A translucent fill as it looks over the page; the page itself when there is no fill. */
function cellGround(fill: string | null | undefined, page: string): string {
  return fill && fill !== 'transparent' ? blend(fill, page) : page;
}

/** White or ink, whichever reads on the accent. */
function readableOn(bg: string): string {
  return contrast('#FFFFFF', bg) >= 4.5 ? '#FFFFFF' : '#141A33';
}

function KnownWordLocations({
  verseKey,
  totalWords,
  knownLemmas,
  render,
}: {
  verseKey: string;
  totalWords: number;
  knownLemmas: ReadonlySet<string>;
  render: (locations: ReadonlySet<string>) => ReactNode;
}) {
  const roots = useAyahRoots(verseKey, knownLemmas.size > 0);
  const j = useJariya();
  // The known-words count: status green (never the accent), judged on its own 12% pill over the reading-style page.
  const knownInk = statusInk('memorized', blend(useReaderInks().background, j.bg), 4.5, 0.12);
  const locations = useMemo(() => {
    const matched = (roots.data ?? []).filter((root) => root.lemma && knownLemmas.has(root.lemma));
    return matched.length > 0 ? new Set(matched.map((root) => root.location)) : NO_KNOWN_LOCATIONS;
  }, [roots.data, knownLemmas]);
  return (
    <>
      {locations.size > 0 && (
        <View style={styles.knownSummaryWrap}>
          <View style={[styles.knownSummaryPill, { backgroundColor: withAlpha(knownInk, 0.12) }]}>
            <View style={[styles.knownSummaryDot, { backgroundColor: knownInk }]} />
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.knownSummaryText, { color: knownInk }]}>
              {copy.knownSummary(locations.size, totalWords)}
            </Text>
          </View>
        </View>
      )}
      {render(locations)}
    </>
  );
}

const styles = StyleSheet.create({
  // One ayah is one row (the Study board): the key, the words, the meaning, and a hairline under it.
  tile: { paddingHorizontal: 4 },
  tileDim: { paddingHorizontal: 4, opacity: 0.38 },
  cardShell: { borderBottomWidth: StyleSheet.hairlineWidth },
  band: { borderRadius: 14, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 16, gap: 8 },
  ayahHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    rowGap: 6,
  },
  keyButton: { minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 3 },
  keyPressed: { opacity: 0.6 },
  keyText: { fontFamily: 'Inter-Bold', fontSize: 13, letterSpacing: 0.2, ...numeric },
  ayahHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  hifzStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  hifzStatusBadgeText: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 11,
    letterSpacing: 0.2,
  },
  quickActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  quickActionHit: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Each word's box holds its sound and meaning together, so the boxes can sit closer than open columns.
  wrap: { ...quranLtr, flexDirection: 'row-reverse', flexWrap: 'wrap', alignItems: 'flex-start', columnGap: 2, rowGap: 4 },
  focus: { flexDirection: 'row', alignItems: 'center', gap: 16, borderRadius: 16, paddingVertical: 14, paddingLeft: 16, paddingRight: 36 },
  focusText: { flex: 1, gap: 4 },
  focusMeaning: { fontFamily: 'Inter-SemiBold' },
  focusSound: { fontFamily: 'Inter-Medium', fontStyle: 'italic' },
  focusActions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  focusButton: { width: 40, height: 40, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth * 2, alignItems: 'center', justifyContent: 'center' },
  focusMore: { minHeight: 40, paddingHorizontal: 18, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  focusMoreText: { fontFamily: 'Inter-SemiBold', fontSize: 15 },
  focusClose: { position: 'absolute', top: 8, right: 8, width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  markedWord: { borderRadius: 12 },
  wordPressed: { opacity: 0.72, transform: [{ scale: 0.97 }] },
  markedBand: { borderWidth: 1 },
  word: { minWidth: 44, minHeight: 44, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth * 2, paddingHorizontal: 6, paddingTop: 4, paddingBottom: 4, alignItems: 'center' },
  knownDot: { position: 'absolute', top: 3, right: 3, width: 5, height: 5, borderRadius: 3 },
  arabic: { fontFamily: 'AmiriQuran', writingDirection: 'rtl', textAlign: 'center' },
  arabicWaiting: { color: 'transparent', textShadowColor: 'transparent' },
  // react-native-web passes whiteSpace through to CSS.
  arabicWeb: { whiteSpace: 'nowrap' } as object,
  translit: { fontFamily: 'Inter-Medium', fontStyle: 'italic', textAlign: 'center', opacity: 0.88 },
  gloss: { fontFamily: 'Inter-Regular', textAlign: 'center' },
  recallMask: {
    minWidth: 42,
    paddingHorizontal: 8,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recallArabicMask: { minWidth: 56, marginVertical: 4 },
  recallMaskText: { fontFamily: 'Inter-SemiBold', fontSize: 12, letterSpacing: 1.5, opacity: 0.7 },
  knownSummaryWrap: { width: '100%', alignItems: 'flex-start', marginBottom: 2 },
  knownSummaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  knownSummaryDot: { width: 5, height: 5, borderRadius: 2.5 },
  knownSummaryText: { fontFamily: 'Inter-SemiBold', fontSize: 11 },
  marker: { ...quranLtr, flexDirection: 'row-reverse', alignItems: 'center' },
  ringHit: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 30, height: 30, borderRadius: 15, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  repeat: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  repeatText: { fontFamily: 'Inter-Regular', fontSize: 13 },
  checkHit: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  // The repeat ring draws its own track in place of the border.
  ringBare: { borderWidth: 0 },
  ringText: { fontFamily: 'NotoKufiArabic-Regular', fontSize: 12 },
  divider: { height: 2 },
});
