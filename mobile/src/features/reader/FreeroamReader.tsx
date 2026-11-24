import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  PixelRatio,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type DimensionValue,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import type { Verse } from '../../api/types';
import { haptics } from '../../haptics';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { readingStyleColors, type TafsirReadingStyle } from '../../theme/readingStyles';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { verseHighlight } from './highlight';
import { arabicFace, wordText } from './script';
import { parseTajweed, tajweedColour } from './tajweed';
import { useReaderSettings, type HighlightStyle, type Script } from './readerSettings';

const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'] as const;
const toArabicDigits = (n: number): string =>
  String(n)
    .split('')
    .map((d) => ARABIC_DIGITS[Number(d)] ?? d)
    .join('');

const MIN_ZOOM = 0.75;
const MAX_ZOOM = 2.6;
const DOUBLE_TAP_ZOOM = 1.55;

/** Progressive apex-to-base widths creating a symmetrical calligraphic pyramid. */
const PYRAMID_TIER_WIDTHS: readonly DimensionValue[] = ['62%', '74%', '86%', '95%', '100%'];
const STANZA_SIZE = 5;

interface FreeroamReaderProps {
  verses: readonly Verse[];
  script: Script;
  tajweed: boolean;
  fontScale: number;
  readerStyle: TafsirReadingStyle;
  highlightStyle: HighlightStyle;
  playingVerseKey: string | null;
  startingVerseKey: string | null;
  initialVerse?: number;
  scrollToVerse?: number;
  onVisibleVerseChange?: (verse: number) => void;
  top: number;
  bottom: number;
  header?: React.ReactElement | null;
  footer?: React.ReactElement | null;
  onVersePress?: (verse: Verse) => void;
  onScrollBeginDrag?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onScrollEndDrag?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onMomentumScrollEnd?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
}

const verseArabicText = (verse: Verse, script: Script): string => {
  const words = verse.words.filter((w) => w.charType !== 'end');
  if (words.length > 0) return words.map((w) => wordText(w, script)).join(' ');
  return verse.textUthmani;
};

/**
 * Illuminated Pyramid Freeroam Reader:
 * Arranges pure Arabic verses into symmetrical apex-to-base calligraphic pyramids
 * (`62%` → `74%` → `86%` → `95%` → `100%`) with gold finial ornaments, inline medallions,
 * 60fps GPU pinch preview, and crisp vector reflow that preserves the pyramid silhouette at any zoom.
 */
export function FreeroamReader({
  verses,
  script,
  tajweed,
  fontScale,
  readerStyle,
  highlightStyle,
  playingVerseKey,
  startingVerseKey,
  initialVerse,
  scrollToVerse,
  top,
  bottom,
  header,
  footer,
  onVersePress,
  onScrollBeginDrag,
  onScrollEndDrag,
  onMomentumScrollEnd,
  onScroll,
  onVisibleVerseChange,
}: FreeroamReaderProps) {
  const j = useJariya();
  const glowColour = useReaderSettings((s) => s.glowColour);
  const { width: windowWidth } = useWindowDimensions();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const canvasTop = useRef(0);
  const verseTops = useRef(new Map<number, number>());
  const targetVerse = scrollToVerse ?? initialVerse;

  const scrollToTarget = useCallback((verse: number | undefined) => {
    if (!verse) return;
    const verseTop = verseTops.current.get(verse);
    if (verseTop === undefined) return;
    scrollRef.current?.scrollTo({ y: Math.max(0, canvasTop.current + verseTop - top - 8), animated: true });
  }, [top]);

  useEffect(() => {
    scrollToTarget(targetVerse);
  }, [scrollToTarget, targetVerse]);

  const handleScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    onScroll?.(event);
    const readingY = event.nativeEvent.contentOffset.y + top + 8 - canvasTop.current;
    let visible: number | null = null;
    for (const [verse, y] of verseTops.current) {
      if (y <= readingY && (visible === null || y > (verseTops.current.get(visible) ?? -1))) visible = verse;
    }
    if (visible !== null) onVisibleVerseChange?.(visible);
  }, [onScroll, onVisibleVerseChange, top]);

  const [zoom, setZoom] = useState(1);
  const [livePercent, setLivePercent] = useState<number | null>(null);
  const committedZoom = useSharedValue(1);
  const previewScale = useSharedValue(1);
  const zoomRef = useRef(1);

  const clampZoom = useCallback((z: number) => Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z)) * 100) / 100, []);

  const commitZoom = useCallback(
    (next: number) => {
      const clamped = clampZoom(next);
      const snapped = Math.abs(clamped - 1) < 0.06 ? 1 : clamped;
      zoomRef.current = snapped;
      committedZoom.value = snapped;
      previewScale.value = 1;
      setZoom(snapped);
      setLivePercent(null);
    },
    [clampZoom, committedZoom, previewScale],
  );

  const stepZoom = useCallback(
    (delta: number) => {
      void haptics.tick();
      commitZoom(clampZoom(zoomRef.current + delta));
    },
    [clampZoom, commitZoom],
  );

  const toggleDoubleTapZoom = useCallback(() => {
    void haptics.select();
    const next = zoomRef.current > 1.08 ? 1 : DOUBLE_TAP_ZOOM;
    previewScale.value = withTiming(next / zoomRef.current, { duration: 160 }, () => {
      runOnJS(commitZoom)(next);
    });
  }, [commitZoom, previewScale]);

  const resetZoom = useCallback(() => {
    void haptics.tick();
    commitZoom(1);
  }, [commitZoom]);

  const hasGestureBuilder = typeof Gesture?.Pinch === 'function' && typeof Gesture?.Tap === 'function';

  const gesture = useMemo(() => {
    if (!hasGestureBuilder) return null;
    const pinch = Gesture.Pinch()
      .onStart(() => {
        runOnJS(setLivePercent)(Math.round(committedZoom.value * 100));
      })
      .onUpdate((e) => {
        const target = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, committedZoom.value * e.scale));
        previewScale.value = target / committedZoom.value;
        runOnJS(setLivePercent)(Math.round(target * 100));
      })
      .onEnd((e) => {
        const target = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, committedZoom.value * e.scale));
        runOnJS(commitZoom)(target);
      });

    const doubleTap = Gesture.Tap()
      .numberOfTaps(2)
      .maxDistance(24)
      .onEnd(() => {
        runOnJS(toggleDoubleTapZoom)();
      });

    return Gesture.Simultaneous(pinch, doubleTap);
  }, [commitZoom, committedZoom, hasGestureBuilder, previewScale, toggleDoubleTapZoom]);

  const previewStyle = useAnimatedStyle(() => ({
    transform: [{ scale: previewScale.value }],
  }));

  const colors = readingStyleColors(readerStyle, j);
  const hl = verseHighlight(j, readerStyle, highlightStyle, glowColour);
  const face = arabicFace(script);
  const effectiveScale = fontScale * zoom;
  const fontRatio = PixelRatio.getFontScale();
  const arabicSize = Math.round(25 * face.sizeFactor * effectiveScale * Math.min(1.12, Math.max(0.92, fontRatio)));
  const lineHeight = Math.round(arabicSize * Math.max(1.88, face.lineRatio * 0.94));
  const ink = readerStyle === 'classic' ? j.ink : colors.text;
  const pageBg = readerStyle === 'classic' ? j.bg : colors.background;
  const medallionColor = readerStyle === 'classic' ? j.goldText : hl.accent;
  const ornamentColor = withAlpha(j.goldBadge, 0.55);
  const ruleColor = withAlpha(j.goldBadge, 0.25);
  const showTajweed = tajweed && (script === 'uthmani' || script === 'naskh');
  const horizontalPad = windowWidth >= 768 ? Math.max(32, Math.round((windowWidth - 680) / 2)) : 16;

  // Group short surahs (<= 7 verses) into one single grand pyramid; longer surahs into 5-verse pyramids.
  const pyramids = useMemo(() => {
    if (verses.length <= 7) return [verses];
    const groups: (readonly Verse[])[] = [];
    for (let i = 0; i < verses.length; i += STANZA_SIZE) {
      groups.push(verses.slice(i, i + STANZA_SIZE));
    }
    return groups;
  }, [verses]);

  const renderVerseInline = (verse: Verse) => {
    const isActive = playingVerseKey === verse.verseKey || startingVerseKey === verse.verseKey;
    const ayahWords = verse.words.filter((w) => w.charType !== 'end');
    const verseHighlightStyle = isActive
      ? highlightStyle === 'glow'
        ? hl.glow
        : { backgroundColor: hl.word }
      : undefined;

    return (
      <Text
        key={verse.verseKey}
        testID={`freeroam-verse-${verse.verseKey}`}
        onPress={onVersePress ? () => onVersePress(verse) : undefined}
        style={verseHighlightStyle}
      >
        {showTajweed && ayahWords.length > 0
          ? ayahWords.map((w, wIdx) => {
              const segs = w.textTajweed ? parseTajweed(w.textTajweed) : null;
              return (
                <Text key={`${verse.verseKey}-${w.position ?? wIdx}`}>
                  {segs
                    ? segs.map((seg, sIdx) => (
                        <Text
                          key={sIdx}
                          style={
                            seg.rule
                              ? {
                                  color: tajweedColour(
                                    seg.rule,
                                    readerStyle,
                                    pageBg,
                                    hl.glow.color,
                                    isActive ? 0.36 : 0.22,
                                  ),
                                }
                              : undefined
                          }
                        >
                          {seg.text}
                        </Text>
                      ))
                    : wordText(w, script)}
                  {' '}
                </Text>
              );
            })
          : `${verseArabicText(verse, script)} `}
        <Text
          style={[
            styles.medallion,
            {
              color: medallionColor,
              fontSize: Math.round(arabicSize * 0.8),
            },
          ]}
        >
          {`\u2009﴿${toArabicDigits(verse.verseNumber)}﴾\u2009`}
        </Text>
      </Text>
    );
  };

  const content = (
    <ScrollView
      ref={scrollRef}
      testID="freeroam-list"
      onScrollBeginDrag={onScrollBeginDrag}
      onScrollEndDrag={onScrollEndDrag}
      onMomentumScrollEnd={onMomentumScrollEnd}
      onScroll={handleScroll}
      scrollEventThrottle={16}
      contentContainerStyle={{
        paddingTop: top,
        paddingBottom: bottom,
        paddingHorizontal: horizontalPad,
      }}
    >
      {header}
      <View
        testID="freeroam-pyramid-canvas"
        style={styles.canvas}
        onLayout={(event) => {
          canvasTop.current = event.nativeEvent.layout.y;
          scrollToTarget(targetVerse);
        }}
      >
        {pyramids.map((group, gIdx) => (
          <View key={group[0]?.verseKey ?? gIdx} style={styles.pyramidSection}>
            {/* Gold apex finial */}
            <View style={styles.apexRow} accessibilityElementsHidden>
              <View style={[styles.apexRule, { backgroundColor: ruleColor }]} />
              <Text style={[styles.apexDiamond, { color: ornamentColor }]}>◆</Text>
              <View style={[styles.apexRule, { backgroundColor: ruleColor }]} />
            </View>

            {/* Symmetrical stepped tiers: narrow apex widening progressively to the full base */}
            {group.map((verse, tierIdx) => {
              const tierWidth =
                PYRAMID_TIER_WIDTHS[Math.min(tierIdx, PYRAMID_TIER_WIDTHS.length - 1)] ?? '100%';
              return (
                <View
                  key={verse.verseKey}
                  testID={`freeroam-tier-${tierIdx}`}
                  style={[styles.tierRow, { width: tierWidth }]}
                  onLayout={(event) => {
                    verseTops.current.set(verse.verseNumber, event.nativeEvent.layout.y);
                    if (targetVerse === verse.verseNumber) scrollToTarget(targetVerse);
                  }}
                >
                  <Text
                    accessibilityLanguage="ar"
                    style={[
                      styles.tierText,
                      {
                        fontFamily: face.family,
                        fontSize: arabicSize,
                        lineHeight,
                        color: ink,
                      },
                    ]}
                  >
                    {renderVerseInline(verse)}
                  </Text>
                </View>
              );
            })}

            {/* Subtle tapered base rule */}
            <View style={[styles.baseRule, { backgroundColor: ruleColor }]} accessibilityElementsHidden />
          </View>
        ))}
      </View>
      {footer}
    </ScrollView>
  );

  const displayPercent = livePercent ?? Math.round(zoom * 100);
  const showControls = livePercent !== null || Math.abs(zoom - 1) >= 0.03;

  return (
    <View style={styles.root}>
      {gesture ? (
        <GestureDetector gesture={gesture}>
          <Animated.View style={[styles.root, previewStyle]}>{content}</Animated.View>
        </GestureDetector>
      ) : (
        content
      )}
      {showControls && (
        <View
          testID="freeroam-zoom-pill"
          style={[
            styles.zoomPill,
            { top: top + 6, backgroundColor: j.surface, borderColor: j.outline, shadowColor: j.ink },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Zoom out"
            onPress={() => stepZoom(-0.2)}
            hitSlop={6}
            style={styles.stepBtn}
          >
            <Text style={[styles.stepText, { color: j.soft }]}>−</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reset freeroam zoom"
            onPress={resetZoom}
            hitSlop={4}
            style={styles.percentBtn}
          >
            <Text style={[styles.zoomPillText, { color: j.ink }]}>
              {`${displayPercent}%`}
              {zoom !== 1 ? <Text style={{ color: j.accent }}> · Reset</Text> : null}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Zoom in"
            onPress={() => stepZoom(0.2)}
            hitSlop={6}
            style={styles.stepBtn}
          >
            <Text style={[styles.stepText, { color: j.soft }]}>+</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  canvas: {
    width: '100%',
    alignItems: 'center',
    paddingVertical: 8,
    gap: 20,
  },
  pyramidSection: {
    width: '100%',
    alignItems: 'center',
    gap: 4,
  },
  apexRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '36%',
    gap: 8,
    marginBottom: 4,
  },
  apexRule: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  apexDiamond: {
    fontSize: 10,
    lineHeight: 14,
  },
  tierRow: {
    alignSelf: 'center',
    alignItems: 'center',
  },
  tierText: {
    width: '100%',
    writingDirection: 'rtl',
    textAlign: 'center',
  },
  medallion: {
    fontWeight: '600',
  },
  baseRule: {
    width: '88%',
    height: StyleSheet.hairlineWidth,
    marginTop: 8,
  },
  zoomPill: {
    position: 'absolute',
    right: 16,
    zIndex: 25,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOpacity: 0.14,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
    gap: 2,
  },
  stepBtn: {
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  stepText: {
    fontSize: 15,
    fontWeight: '600',
  },
  percentBtn: {
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  zoomPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
