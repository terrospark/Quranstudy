import { useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import * as Speech from 'expo-speech';
import { useChapters } from '../../api/queries';
import { coversLabel, useTafsir, type TafsirLanguage, type TafsirLevel } from '../../api/tafsir';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useTafsirReading, TAFSIR_READING_STYLES } from '../../state/tafsirReading';
import { withAlpha } from '../../theme/contrast';
import { readingStyleColors, readingStyleSwatchBackground, readingStyleSwatchText } from '../../theme/readingStyles';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { ErrorCard } from '../../ui/ErrorCard';
import { Icon, type IconName } from '../../ui/icons';
import { SegmentedControl } from '../../ui/native/SegmentedControl';
import { Shimmer } from '../../ui/Shimmer';
import { sheet } from '../reader/sheetStyles';
import { nextAyah, prevAyah } from './step';
import { READING_STYLE_COPY, TafsirText } from './TafsirText';
import { blocksText, chunkTafsirBlocks, readingTime, tafsirBlocks } from './tafsirBlocks';
import { Tip } from '../../ui/Tip';
import { AyahPicker } from './AyahPicker';
import { TafsirBookPicker } from './TafsirBookPicker';
import { bookFor } from './tafsirBooks';
import { markTipSeen } from '../../state/tips';

const LANGUAGES: readonly { value: TafsirLanguage; label: string }[] = [
  { value: 'en', get label() { return copy.tafsirLanguageEnglish; } },
  { value: 'ar', get label() { return copy.tafsirLanguageArabic; } },
];

function StepButton({
  icon,
  label,
  onPress,
  color,
  borderColor,
  backgroundColor,
}: {
  icon: IconName;
  label: string;
  onPress: (() => void) | null;
  color?: string;
  borderColor?: string;
  backgroundColor?: string;
}) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !onPress }}
      disabled={!onPress}
      onPress={onPress ?? undefined}
      hitSlop={4}
      style={[
        styles.step,
        borderColor ? { borderColor, backgroundColor } : null,
        !onPress && styles.disabled,
      ]}
    >
      <Icon name={icon} size={20} color={color ?? j.soft} />
    </Pressable>
  );
}

function FullScreenGlyph({ active, color }: { active: boolean; color: string }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {active ? (
        <Path
          d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"
          stroke={color}
          strokeWidth={2}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <Path
          d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"
          stroke={color}
          strokeWidth={2}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </Svg>
  );
}

/** The tafsir of one ayah (or the group of ayahs it is explained with), at three depths. */
/** The page width, in points, from which Tafsir lays out in two columns. */
export const WIDE_FROM = 860;

export function TafsirSheet({ verseKey, level: initialLevel }: { verseKey: string; level: TafsirLevel }) {
  const j = useJariya();
  const insets = useContext(SafeAreaInsetsContext) ?? { top: 44, bottom: 24, left: 0, right: 0 };
  const [key, setKey] = useState(verseKey);
  const [level, setLevel] = useState<TafsirLevel>(initialLevel);
  const [showInfo, setShowInfo] = useState(false);
  // On a wide page (an iPad) the controls sit beside the commentary instead of above it.
  const [wide, setWide] = useState(false);
  const [picking, setPicking] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);
  const [chunkCount, setChunkCount] = useState(1);
  const [progress, setProgress] = useState(0);
  const [speechStatus, setSpeechStatus] = useState<'idle' | 'speaking' | 'paused'>('idle');
  const [highlightedBlock, setHighlightedBlock] = useState<number | null>(null);
  const reading = useTafsirReading();
  const recitationPlaying = usePlayer((state) => state.playing);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const blockPositions = useRef(new Map<number, number>());
  const readingAreaTop = useRef(0);
  const speechSession = useRef(0);
  const speechQueue = useRef<{ text: string; blockIndex: number }[]>([]);
  const speechIndex = useRef(0);
  const { data, isLoading, error, refetch } = useTafsir(level, key, true, reading.language);
  const chapters = useChapters().data;
  const versesIn = useCallback((c: number) => chapters?.find((ch) => ch.id === c)?.versesCount, [chapters]);

  const html = data?.html;
  const covers = useMemo(() => data?.covers ?? [key], [data, key]);
  const range = coversLabel(covers);
  const book = bookFor(reading.language, level);
  const bookId = `${reading.language}_${level}` as const;
  const depthName = level === 'simple' ? copy.tafsirSimple : level === 'moderate' ? copy.tafsirModerate : copy.tafsirDetailed;
  const blocks = useMemo(() => (html ? tafsirBlocks(html) : []), [html]);
  const chunks = useMemo(
    () => (level === 'simple' ? (blocks.length ? [blocks] : []) : chunkTafsirBlocks(blocks)),
    [blocks, level],
  );
  const visibleBlocks = chunks.slice(0, chunkCount).flat();
  const readingMinutes = useMemo(() => readingTime(blocksText(blocks)), [blocks]);

  const resetToken = `${key}|${level}|${html ?? ''}`;
  const [prevResetToken, setPrevResetToken] = useState(resetToken);
  if (prevResetToken !== resetToken) {
    setPrevResetToken(resetToken);
    setChunkCount(1);
    setProgress(0);
  }
  if (recitationPlaying && speechStatus !== 'idle') {
    setSpeechStatus('idle');
    setHighlightedBlock(null);
  }

  const stopSpeech = useCallback(() => {
    speechSession.current += 1;
    speechQueue.current = [];
    speechIndex.current = 0;
    Speech.stop();
    setSpeechStatus('idle');
    setHighlightedBlock(null);
  }, []);

  const speakNext = useRef<() => void>(() => undefined);
  useEffect(() => {
    speakNext.current = () => {
      if (speechIndex.current >= speechQueue.current.length) {
        setSpeechStatus('idle');
        setHighlightedBlock(null);
        return;
      }
      const session = speechSession.current;
      const paragraph = speechQueue.current[speechIndex.current]!;
      setHighlightedBlock(paragraph.blockIndex);
      // Open any "Continue reading" sections the speech has reached, so the highlight is on screen.
      let shown = 0;
      let needed = 0;
      for (const chunk of chunks) {
        needed += 1;
        shown += chunk.length;
        if (paragraph.blockIndex < shown) break;
      }
      setChunkCount((count) => Math.max(count, needed));
      const y = readingAreaTop.current + (blockPositions.current.get(paragraph.blockIndex) ?? paragraph.blockIndex * 80);
      scrollRef.current?.scrollTo({ y: Math.max(0, y - 72), animated: true });
      Speech.speak(paragraph.text, {
        ...(reading.language === 'en' ? {} : { language: reading.language }),
        onDone: () => {
          if (session !== speechSession.current) return;
          speechIndex.current += 1;
          speakNext.current();
        },
        onError: () => {
          if (session === speechSession.current) stopSpeech();
        },
      });
    };
  });

  useEffect(() => {
    if (recitationPlaying) {
      speechSession.current += 1;
      speechQueue.current = [];
      speechIndex.current = 0;
      Speech.stop();
    }
  }, [recitationPlaying]);

  useEffect(() => {
    return () => stopSpeech();
  }, [key, level, reading.language, stopSpeech]);

  const go = (to: string | null) =>
    to
      ? () => {
          void haptics.select();
          setKey(to);
        }
      : null;

  const listen = () => {
    if (speechStatus === 'speaking') {
      void Speech.pause();
      setSpeechStatus('paused');
      return;
    }
    if (speechStatus === 'paused') {
      void Speech.resume();
      setSpeechStatus('speaking');
      return;
    }
    if (recitationPlaying) usePlayer.getState().pause();
    const queue = blocks
      .map((block, blockIndex) => ({
        text: reading.language === 'en'
          ? block.kind === 'p' && !block.rtl ? block.runs.filter((run) => !run.arabic).map((run) => run.text).join('').trim() : ''
          : block.runs.map((run) => run.text).join('').trim(),
        blockIndex,
      }))
      .filter((item) => item.text.length > 0);
    if (!queue.length) return;
    speechSession.current += 1;
    speechQueue.current = queue;
    speechIndex.current = 0;
    setSpeechStatus('speaking');
    speakNext.current();
  };

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const max = contentSize.height - layoutMeasurement.height;
    setProgress(max > 0 ? Math.min(1, Math.max(0, contentOffset.y / max)) : 0);
  };

  const pageColors = readingStyleColors(reading.style, j);
  const isStyled = reading.style !== 'classic';
  const ink = isStyled ? pageColors.text : j.ink;
  const headingInk = isStyled ? pageColors.heading : j.ink;
  const mutedInk = isStyled ? withAlpha(pageColors.text, 0.68) : j.muted;
  const softInk = isStyled ? withAlpha(pageColors.text, 0.82) : j.soft;
  const borderInk = isStyled ? withAlpha(pageColors.text, 0.16) : j.outline;
  const cardBg = isStyled ? withAlpha(pageColors.text, 0.045) : j.surface;
  const accentInk = isStyled ? pageColors.accent : j.goldText;
  const accentFaint = isStyled ? withAlpha(pageColors.accent, 0.14) : j.goldFaint;
  const chapterName = useMemo(() => {
    const chapterId = Number((covers[0] ?? key).split(':')[0]);
    return chapters?.find((ch) => ch.id === chapterId)?.nameSimple;
  }, [chapters, covers, key]);

  const content = (
    <ScrollView
      ref={scrollRef}
      onScroll={onScroll}
      scrollEventThrottle={32}
      testID="tafsir-scroll"
      onLayout={(event) => setWide(event.nativeEvent.layout.width >= WIDE_FROM)}
      style={{ flex: 1, backgroundColor: pageColors.background }}
      contentContainerStyle={[
        sheet.body,
        styles.sheetBody,
        { backgroundColor: pageColors.background },
        fullScreen && {
          paddingTop: Math.max(20, insets.top + 10),
          paddingBottom: Math.max(36, insets.bottom + 24),
        },
      ]}
    >
      <View style={[styles.column, fullScreen && styles.columnFullScreen, wide && styles.columnWide]}>
        {/* Top Reading Progress Bar */}
        <View style={[styles.progressTrack, { backgroundColor: borderInk }]}>
          <View testID="tafsir-progress" style={[styles.progressFill, { width: `${progress * 100}%`, backgroundColor: j.gold }]} />
        </View>

        <View testID="tafsir-layout" style={wide ? styles.split : styles.stack}>
        <View testID="tafsir-side" style={wide ? styles.side : styles.stack}>
        {/* Header Navigation Row */}
        <View style={styles.titleRow}>
          <StepButton
            icon="back"
            label={copy.tafsirPrev}
            color={ink}
            borderColor={borderInk}
            backgroundColor={cardBg}
            onPress={go(prevAyah(covers, versesIn))}
          />
          <Pressable
            testID="tafsir-choose-ayah"
            accessibilityRole="button"
            accessibilityLabel={copy.tafsirChooseAyah}
            accessibilityHint={chapterName ? `${chapterName}, ${range.text}` : undefined}
            onPress={() => {
              void haptics.select();
              setPicking(true);
            }}
            style={({ pressed }) => [styles.titleCenter, pressed && { opacity: 0.6 }]}
          >
            <Text accessibilityRole="header" style={[sheet.heading, styles.title, { color: headingInk }]}>
              {copy.tafsir}
            </Text>
            {chapterName ? (
              <View style={styles.surahPickRow}>
                <Text accessibilityElementsHidden numberOfLines={1} style={[styles.surahSub, { color: accentInk }]}>
                  {`${chapterName} · ${range.text}`}
                </Text>
                <View style={styles.surahPickChevron}>
                  <Icon name="chevron" mirror={false} size={12} color={accentInk} />
                </View>
              </View>
            ) : null}
          </Pressable>
          <StepButton
            icon="info"
            label={copy.tafsirLevel}
            color={showInfo ? accentInk : softInk}
            borderColor={showInfo ? accentInk : borderInk}
            backgroundColor={showInfo ? accentFaint : cardBg}
            onPress={() => setShowInfo((shown) => !shown)}
          />
          <StepButton
            icon="chevron"
            label={copy.tafsirNext}
            color={ink}
            borderColor={borderInk}
            backgroundColor={cardBg}
            onPress={go(nextAyah(covers, versesIn))}
          />
        </View>

        {/* Depth Selector & Quick Actions Toolbar */}
        <View style={[styles.toolbarCard, { backgroundColor: cardBg, borderColor: borderInk }]}>
          <TafsirBookPicker
            language={reading.language}
            level={level}
            onChoose={(language, next) => {
              if (language !== reading.language) reading.setLanguage(language);
              setLevel(next);
            }}
            ink={ink}
            mutedInk={mutedInk}
            borderInk={borderInk}
            accentInk={accentInk}
            accentFaint={accentFaint}
          />
          <View style={styles.actionRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.tafsirReadingControls}
              hitSlop={{ top: 2, bottom: 2 }}
              accessibilityState={{ expanded: showControls }}
              onPress={() => {
                markTipSeen('tafsir');
                setShowControls((shown) => !shown);
              }}
              style={[
                styles.actionButton,
                {
                  borderColor: showControls ? accentInk : borderInk,
                  backgroundColor: showControls ? accentFaint : 'transparent',
                },
              ]}
            >
              <Text style={[styles.actionText, { color: showControls ? accentInk : ink }]}>Aa</Text>
            </Pressable>
            <Pressable
              testID="tafsir-fullscreen-button"
              hitSlop={{ top: 2, bottom: 2 }}
              accessibilityRole="button"
              accessibilityLabel={fullScreen ? 'Exit full screen' : 'Full screen'}
              accessibilityState={{ expanded: fullScreen }}
              onPress={() => {
                void haptics.select();
                setFullScreen((prev) => !prev);
              }}
              style={[
                styles.fullScreenButton,
                {
                  borderColor: fullScreen ? accentInk : borderInk,
                  backgroundColor: fullScreen ? accentFaint : 'transparent',
                },
              ]}
            >
              <FullScreenGlyph active={fullScreen} color={fullScreen ? accentInk : ink} />
              <Text style={[styles.actionText, { color: fullScreen ? accentInk : ink }]}>
                {fullScreen ? 'Exit full screen' : 'Full screen'}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={speechStatus === 'speaking' ? copy.tafsirPauseListening : speechStatus === 'paused' ? copy.tafsirResumeListening : copy.tafsirListen}
              hitSlop={{ top: 2, bottom: 2 }}
              onPress={listen}
              style={[styles.listenButton, { backgroundColor: accentFaint, borderColor: withAlpha(accentInk, 0.28) }]}
            >
              <Icon name={speechStatus === 'speaking' ? 'pause' : 'play'} size={17} color={accentInk} />
              <Text style={[styles.actionText, { color: accentInk }]}>
                {speechStatus === 'speaking' ? copy.pause : speechStatus === 'paused' ? copy.play : copy.tafsirListen}
              </Text>
            </Pressable>
            {speechStatus !== 'idle' && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={copy.tafsirStopListening}
                hitSlop={{ top: 2, bottom: 2 }}
                onPress={stopSpeech}
                style={[styles.actionButton, { borderColor: borderInk }]}
              >
                <Text style={[styles.actionText, { color: ink }]}>■</Text>
              </Pressable>
            )}
          </View>
        </View>

        <Tip id="tafsir" hidden={recitationPlaying || speechStatus === 'speaking'} />

        {/* Expandable Typography, Theme & Language Drawer */}
        {showControls && (
          <View style={[styles.controls, { borderColor: borderInk, backgroundColor: cardBg }]}>
            <View style={[styles.sizeRow, { backgroundColor: pageColors.background, borderColor: borderInk }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={copy.tafsirDecreaseTextSize}
                accessibilityState={{ disabled: reading.size <= 0.85 }}
                disabled={reading.size <= 0.85}
                onPress={() => reading.setSize(Math.max(0.85, Math.round((reading.size - 0.1) * 100) / 100))}
                style={[styles.sizeButton, reading.size <= 0.85 && styles.disabled]}
              >
                <Text style={[styles.sizeButtonText, { color: ink }]}>A−</Text>
              </Pressable>
              <View style={[styles.sizeDivider, { backgroundColor: borderInk }]} />
              <Text accessibilityRole="text" style={[styles.sizeValue, { color: ink }]}>
                {copy.tafsirTextSize(Math.round(reading.size * 100))}
              </Text>
              <View style={[styles.sizeDivider, { backgroundColor: borderInk }]} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={copy.tafsirIncreaseTextSize}
                accessibilityState={{ disabled: reading.size >= 1.6 }}
                disabled={reading.size >= 1.6}
                onPress={() => reading.setSize(Math.min(1.6, Math.round((reading.size + 0.1) * 100) / 100))}
                style={[styles.sizeButton, reading.size >= 1.6 && styles.disabled]}
              >
                <Text style={[styles.sizeButtonText, { color: ink }]}>A+</Text>
              </Pressable>
            </View>
            <View accessibilityRole="radiogroup" accessibilityLabel={copy.tafsirReadingControls} style={styles.swatches}>
              {TAFSIR_READING_STYLES.map((style) => {
                const selected = reading.style === style;
                return (
                  <Pressable
                    key={style}
                    accessibilityRole="radio"
                    accessibilityLabel={READING_STYLE_COPY[style]}
                    accessibilityState={{ selected }}
                    onPress={() => reading.setStyle(style)}
                    style={styles.swatchCol}
                  >
                    <View
                      style={[
                        styles.swatch,
                        {
                          backgroundColor: readingStyleSwatchBackground(style),
                          borderColor: selected ? accentInk : borderInk,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.swatchAa,
                          {
                            color: readingStyleSwatchText(style),
                            fontFamily:
                              style === 'easy' || style === 'highContrast' || style === 'night'
                                ? font.uiMedium
                                : font.reading,
                          },
                        ]}
                      >
                        Aa
                      </Text>
                    </View>
                    <Text
                      accessibilityElementsHidden
                      numberOfLines={1}
                      style={[
                        styles.swatchCaption,
                        { color: selected ? ink : mutedInk, fontFamily: selected ? font.uiSemiBold : font.ui },
                      ]}
                    >
                      {style === 'highContrast' ? 'Contrast' : READING_STYLE_COPY[style]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <SegmentedControl
              label={copy.tafsirLanguage}
              options={LANGUAGES}
              value={reading.language}
              onChange={reading.setLanguage}
            />
            {reading.language === 'en' && (
              <View style={styles.switchRow}>
                <Text style={[styles.switchLabel, { color: ink }]}>{copy.tafsirArabicQuotes}</Text>
                <Switch
                  accessibilityRole="switch"
                  accessibilityLabel={copy.tafsirArabicQuotes}
                  value={reading.showArabic}
                  onValueChange={reading.setShowArabic}
                  trackColor={{ true: j.accent, false: j.ringTrack }}
                />
              </View>
            )}
          </View>
        )}

        {showInfo && (
          <View style={[styles.infoCard, { backgroundColor: cardBg, borderColor: borderInk }]}>
            <Text accessibilityRole="header" style={[styles.bookTitle, { color: headingInk }]}>
              {copy.tafsirAboutBook(book.name)}
            </Text>
            <Text testID="tafsir-book-about" style={[styles.info, { color: ink }]}>{copy.tafsirBookAbout[bookId]}</Text>
            {[
              [copy.tafsirAuthor, copy.tafsirBookAuthor[bookId]],
              [copy.tafsirLanguage, copy.tafsirBookLanguage[bookId]],
              [copy.tafsirLevel, depthName],
              [copy.tafsirEntry, !data ? '' : !data.html ? copy.tafsirEntryNone : range.plural ? copy.tafsirEntryMany : copy.tafsirEntryOne],
            ].map(([label, value]) =>
              value ? (
                <View key={label} style={[styles.bookRow, { borderTopColor: borderInk }]}>
                  <Text style={[styles.bookLabel, { color: mutedInk }]}>{label}</Text>
                  <Text style={[styles.bookValue, { color: ink }]}>{value}</Text>
                </View>
              ) : null,
            )}
            <Text style={[styles.info, { color: softInk }]}>{copy.tafsirInfo}</Text>
          </View>
        )}

        {/* Scholarly Source & Ayah Coverage Header Card */}
        <View style={[styles.metaCard, { backgroundColor: cardBg, borderColor: borderInk }]}>
          <View style={styles.metaTopRow}>
            <View style={[styles.sourceIconWrap, { backgroundColor: accentFaint }]}>
              <Icon name="tafsir" size={16} color={accentInk} />
            </View>
            <View style={styles.metaTitleStack}>
              <Text style={[styles.source, { color: headingInk }]}>{data?.source ?? ' '}</Text>
              {data?.html ? (
                <Text style={[styles.readingTime, { color: mutedInk }]}>
                  {copy.tafsirMinutesRead(readingMinutes)}
                </Text>
              ) : null}
            </View>
            <View style={[styles.refPill, { backgroundColor: accentFaint, borderColor: withAlpha(accentInk, 0.25) }]}>
              <Text style={[styles.ref, { color: accentInk }]}>
                {range.plural ? copy.tafsirAyahs(range.text) : copy.tafsirAyah(range.text)}
              </Text>
            </View>
          </View>
        </View>

        </View>
        <View style={wide ? styles.main : styles.stack}>
        {/* Main Commentary Body */}
        {error && !data ? (
          <ErrorCard error={error} message={copy.errorTafsir} onRetry={() => void refetch()} />
        ) : isLoading || !data ? (
          <View style={[styles.loadingCard, { backgroundColor: cardBg, borderColor: borderInk }]} testID="tafsir-loading">
            <Shimmer width="100%" height={18} />
            <Shimmer width="100%" height={18} />
            <Shimmer width={220} height={18} />
          </View>
        ) : data.html ? (
          <View style={[styles.passageCard, { backgroundColor: pageColors.background, borderColor: borderInk }]}>
            <View style={[styles.passageAccentBar, { backgroundColor: j.gold }]} />
            <TafsirText
              html={data.html}
              blocks={visibleBlocks}
              size={18 * reading.size}
              style={reading.style}
              language={reading.language}
              showArabic={reading.language === 'en' ? reading.showArabic : true}
              highlightedBlock={highlightedBlock}
              onAreaLayout={(y) => {
                readingAreaTop.current = y;
              }}
              onBlockLayout={(index, y) => blockPositions.current.set(index, y)}
            />
            {chunkCount < chunks.length && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={copy.tafsirContinueReading}
                onPress={() => setChunkCount((count) => Math.min(chunks.length, count + 1))}
                style={[styles.continue, { borderColor: withAlpha(accentInk, 0.35), backgroundColor: accentFaint }]}
              >
                <Text style={[styles.continueText, { color: accentInk }]}>{copy.tafsirContinueReading}</Text>
              </Pressable>
            )}
          </View>
        ) : (
          <Text style={[styles.info, { color: softInk }]}>{copy.tafsirEmpty}</Text>
        )}
        </View>
        </View>
      </View>
      <AyahPicker
        visible={picking}
        chapters={chapters}
        current={key}
        colours={{ background: pageColors.background, ink, mutedInk, borderInk, cardBg, accentInk, accentFaint }}
        onChoose={(next) => {
          setPicking(false);
          setKey(next);
        }}
        onClose={() => setPicking(false)}
      />
    </ScrollView>
  );

  if (fullScreen) {
    return (
      <Modal
        visible
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setFullScreen(false)}
      >
        <View testID="tafsir-fullscreen-modal" style={{ flex: 1, backgroundColor: pageColors.background }}>
          {content}
        </View>
      </Modal>
    );
  }

  return content;
}

const styles = StyleSheet.create({
  sheetBody: { paddingBottom: 36 },
  column: { width: '100%', maxWidth: 680, alignSelf: 'center', gap: 14 },
  columnFullScreen: { maxWidth: 820 },
  columnWide: { maxWidth: 1180 },
  stack: { gap: 14 },
  split: { flexDirection: 'row', alignItems: 'flex-start', gap: 24 },
  side: { width: 340, gap: 14 },
  main: { flex: 1, gap: 14 },
  progressTrack: { height: 3, overflow: 'hidden', borderRadius: 2 },
  progressFill: { height: 3, borderRadius: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  titleCenter: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  title: { textAlign: 'center' },
  surahSub: { fontFamily: font.uiMedium, fontSize: 12, marginTop: 1 },
  surahPickRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 },
  surahPickChevron: { transform: [{ rotate: '90deg' }] },
  step: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.3 },
  toolbarCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 10,
    gap: 10,
  },
  actionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  actionButton: {
    minWidth: 44,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 14,
  },
  fullScreenButton: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  listenButton: {
    flex: 1,
    minHeight: 40,
    minWidth: 92,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  actionText: { fontFamily: font.uiSemiBold, fontSize: 14 },
  controls: { gap: 12, borderWidth: 1, borderRadius: 18, padding: 14 },
  sizeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  sizeButton: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  sizeDivider: { width: StyleSheet.hairlineWidth, height: 24 },
  sizeButtonText: { fontFamily: font.uiSemiBold, fontSize: 17 },
  sizeValue: { minWidth: 84, textAlign: 'center', fontFamily: font.uiSemiBold, fontSize: 14 },
  swatches: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  swatchCol: { flex: 1, alignItems: 'center', gap: 4 },
  swatch: {
    width: '100%',
    minWidth: 48,
    minHeight: 44,
    borderWidth: 2,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchAa: { fontSize: 17 },
  swatchCaption: { fontSize: 11 },
  switchRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  switchLabel: { fontFamily: font.uiMedium, fontSize: 15 },
  infoCard: { borderRadius: 14, borderWidth: 1, padding: 12, gap: 8 },
  bookTitle: { fontFamily: font.uiSemiBold, fontSize: 16 },
  bookRow: { flexDirection: 'row', gap: 12, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth },
  bookLabel: { fontFamily: font.ui, fontSize: 13, width: 92 },
  bookValue: { fontFamily: font.uiSemiBold, fontSize: 13, flex: 1 },
  info: { fontFamily: font.ui, fontSize: 14, lineHeight: 20 },
  metaCard: {
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  metaTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sourceIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaTitleStack: { flex: 1, gap: 2 },
  source: { fontFamily: font.uiSemiBold, fontSize: 15 },
  refPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  ref: { fontFamily: font.uiSemiBold, fontSize: 13 },
  readingTime: { fontFamily: font.ui, fontSize: 12.5 },
  loadingCard: { gap: 12, borderRadius: 18, borderWidth: 1, padding: 18 },
  passageCard: {
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 18,
    overflow: 'hidden',
  },
  passageAccentBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3,
    opacity: 0.75,
  },
  continue: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 24,
    marginTop: 14,
  },
  continueText: { fontFamily: font.uiSemiBold, fontSize: 15 },
});
