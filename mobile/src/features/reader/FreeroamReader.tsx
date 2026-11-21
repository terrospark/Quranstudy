import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlashList, type FlashListRef, type ListRenderItem } from '@shopify/flash-list';
import {
  PixelRatio,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import type { Verse } from '../../api/types';
import { haptics } from '../../haptics';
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

const CHUNK_SIZE = 6;
const MIN_ZOOM = 0.75;
const MAX_ZOOM = 2.6;
const DOUBLE_TAP_ZOOM = 1.6;

interface FreeroamChunk {
  key: string;
  verses: readonly Verse[];
}

interface FreeroamReaderProps {
  verses: readonly Verse[];
  script: Script;
  tajweed: boolean;
  fontScale: number;
  translationScale: number;
  showTranslation: boolean;
  readerStyle: TafsirReadingStyle;
  highlightStyle: HighlightStyle;
  playingVerseKey: string | null;
  startingVerseKey: string | null;
  initialVerse?: number;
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

const stripTags = (raw: string): string => raw.replace(/<[^>]+>/g, '').trim();

const verseArabicText = (verse: Verse, script: Script): string => {
  const words = verse.words.filter((w) => w.charType !== 'end');
  if (words.length > 0) return words.map((w) => wordText(w, script)).join(' ');
  return verse.textUthmani;
};

const FreeroamChunkBlock = memo(function FreeroamChunkBlock({
  chunk,
  script,
  tajweed,
  zoom,
  fontScale,
  translationScale,
  showTranslation,
  readerStyle,
  highlightStyle,
  glowColour,
  playingVerseKey,
  startingVerseKey,
  onVersePress,
}: {
  chunk: FreeroamChunk;
  script: Script;
  tajweed: boolean;
  zoom: number;
  fontScale: number;
  translationScale: number;
  showTranslation: boolean;
  readerStyle: TafsirReadingStyle;
  highlightStyle: HighlightStyle;
  glowColour: Parameters<typeof verseHighlight>[3];
  playingVerseKey: string | null;
  startingVerseKey: string | null;
  onVersePress?: (verse: Verse) => void;
}) {
  const j = useJariya();
  const colors = readingStyleColors(readerStyle, j);
  const hl = verseHighlight(j, readerStyle, highlightStyle, glowColour);
  const face = arabicFace(script);
  const effectiveScale = fontScale * zoom;
  const fontRatio = PixelRatio.getFontScale();
  const arabicSize = Math.round(25 * face.sizeFactor * effectiveScale * Math.min(1.15, Math.max(0.9, fontRatio)));
  const lineHeight = Math.round(arabicSize * Math.max(1.85, face.lineRatio * 0.92));
  const ink = readerStyle === 'classic' ? j.ink : colors.text;
  const muted = readerStyle === 'classic' ? j.soft : colors.text;
  const pageBg = readerStyle === 'classic' ? j.bg : colors.background;
  const showTajweed = tajweed && (script === 'uthmani' || script === 'naskh');

  return (
    <View style={styles.chunkWrap}>
      <Text
        accessibilityLanguage="ar"
        style={[
          styles.flowParagraph,
          {
            fontFamily: face.family,
            fontSize: arabicSize,
            lineHeight,
            color: ink,
          },
        ]}
      >
        {chunk.verses.map((verse, idx) => {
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
              <Text style={[styles.medallion, { color: hl.accent, fontSize: Math.round(arabicSize * 0.82) }]}>
                {`﴿${toArabicDigits(verse.verseNumber)}﴾`}
              </Text>
              {idx < chunk.verses.length - 1 ? '  ' : ''}
            </Text>
          );
        })}
      </Text>

      {showTranslation && (
        <View style={[styles.translationBlock, { borderTopColor: j.outline }]}>
          {chunk.verses.map((verse) => {
            const tr = verse.translations[0]?.text ? stripTags(verse.translations[0].text) : '';
            if (!tr) return null;
            const trSize = Math.round(14.5 * translationScale * Math.min(1.35, Math.max(0.85, zoom)));
            return (
              <Text
                key={`tr-${verse.verseKey}`}
                style={[styles.translationLine, { color: muted, fontSize: trSize, lineHeight: Math.round(trSize * 1.48) }]}
              >
                <Text style={{ color: hl.accent, fontWeight: '600' }}>{`${verse.verseNumber}. `}</Text>
                {tr}
              </Text>
            );
          })}
        </View>
      )}
    </View>
  );
});

/**
 * Quran Majeed-style Freeroam Reader:
 * Continuous flowing Arabic script with inline ayah medallions (`﴿١﴾`) and live pinch-to-reflow
 * zoom that dynamically scales typography to always fit the screen width with zero horizontal clipping.
 */
export function FreeroamReader({
  verses,
  script,
  tajweed,
  fontScale,
  translationScale,
  showTranslation,
  readerStyle,
  highlightStyle,
  playingVerseKey,
  startingVerseKey,
  initialVerse,
  top,
  bottom,
  header,
  footer,
  onVersePress,
  onScrollBeginDrag,
  onScrollEndDrag,
  onMomentumScrollEnd,
  onScroll,
}: FreeroamReaderProps) {
  const j = useJariya();
  const glowColour = useReaderSettings((s) => s.glowColour);
  const { width: windowWidth } = useWindowDimensions();
  const listRef = useRef<FlashListRef<FreeroamChunk>>(null);

  const [zoom, setZoom] = useState(1);
  const [pinching, setPinching] = useState(false);
  const baseZoomRef = useRef(1);
  const zoomRef = useRef(1);
  const lastReportedRef = useRef(1);

  const clampZoom = useCallback((z: number) => Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z)) * 100) / 100, []);

  const applyLiveZoom = useCallback(
    (next: number) => {
      const clamped = clampZoom(next);
      // Update smoothly without spamming redundant re-renders for sub-2% jitters.
      if (Math.abs(clamped - lastReportedRef.current) >= 0.03) {
        lastReportedRef.current = clamped;
        zoomRef.current = clamped;
        setZoom(clamped);
      }
    },
    [clampZoom],
  );

  const finishZoom = useCallback(
    (next: number) => {
      const clamped = clampZoom(next);
      const snapped = Math.abs(clamped - 1) < 0.06 ? 1 : clamped;
      lastReportedRef.current = snapped;
      zoomRef.current = snapped;
      baseZoomRef.current = snapped;
      setZoom(snapped);
      setPinching(false);
    },
    [clampZoom],
  );

  const startPinch = useCallback(() => {
    baseZoomRef.current = zoomRef.current;
    setPinching(true);
  }, []);

  const toggleDoubleTapZoom = useCallback(() => {
    void haptics.select();
    const next = zoomRef.current > 1.08 ? 1 : DOUBLE_TAP_ZOOM;
    lastReportedRef.current = next;
    zoomRef.current = next;
    baseZoomRef.current = next;
    setZoom(next);
  }, []);

  const resetZoom = useCallback(() => {
    void haptics.tick();
    lastReportedRef.current = 1;
    zoomRef.current = 1;
    baseZoomRef.current = 1;
    setZoom(1);
  }, []);

  const chunks = useMemo<FreeroamChunk[]>(() => {
    const out: FreeroamChunk[] = [];
    for (let i = 0; i < verses.length; i += CHUNK_SIZE) {
      const slice = verses.slice(i, i + CHUNK_SIZE);
      out.push({ key: slice[0]?.verseKey ?? String(i), verses: slice });
    }
    return out;
  }, [verses]);

  const initialChunkIndex = useMemo(() => {
    if (!initialVerse || initialVerse <= 1) return undefined;
    const idx = chunks.findIndex((c) => c.verses.some((v) => v.verseNumber === initialVerse));
    return idx > 0 ? idx : undefined;
  }, [chunks, initialVerse]);

  // Auto-follow playing verse across flowing chunks.
  useEffect(() => {
    if (!playingVerseKey) return;
    const idx = chunks.findIndex((c) => c.verses.some((v) => v.verseKey === playingVerseKey));
    if (idx >= 0) {
      listRef.current?.scrollToIndex({ index: idx, animated: true, viewOffset: top + 16 });
    }
  }, [chunks, playingVerseKey, top]);

  const hasGestureBuilder = typeof Gesture?.Pinch === 'function' && typeof Gesture?.Tap === 'function';

  const gesture = useMemo(() => {
    if (!hasGestureBuilder) return null;
    const pinch = Gesture.Pinch()
      .onStart(() => {
        runOnJS(startPinch)();
      })
      .onUpdate((e) => {
        runOnJS(applyLiveZoom)(baseZoomRef.current * e.scale);
      })
      .onEnd((e) => {
        runOnJS(finishZoom)(baseZoomRef.current * e.scale);
      });

    const doubleTap = Gesture.Tap()
      .numberOfTaps(2)
      .maxDistance(24)
      .onEnd(() => {
        runOnJS(toggleDoubleTapZoom)();
      });

    return Gesture.Simultaneous(pinch, doubleTap);
  }, [applyLiveZoom, finishZoom, hasGestureBuilder, startPinch, toggleDoubleTapZoom]);

  const renderItem = useCallback<ListRenderItem<FreeroamChunk>>(
    ({ item }) => (
      <FreeroamChunkBlock
        chunk={item}
        script={script}
        tajweed={tajweed}
        zoom={zoom}
        fontScale={fontScale}
        translationScale={translationScale}
        showTranslation={showTranslation}
        readerStyle={readerStyle}
        highlightStyle={highlightStyle}
        glowColour={glowColour}
        playingVerseKey={playingVerseKey}
        startingVerseKey={startingVerseKey}
        onVersePress={onVersePress}
      />
    ),
    [
      fontScale,
      glowColour,
      highlightStyle,
      onVersePress,
      playingVerseKey,
      readerStyle,
      script,
      showTranslation,
      startingVerseKey,
      tajweed,
      translationScale,
      zoom,
    ],
  );

  const list = (
    <FlashList
      ref={listRef}
      testID="freeroam-list"
      data={chunks}
      keyExtractor={(item) => item.key}
      renderItem={renderItem}
      initialScrollIndex={initialChunkIndex}
      onScrollBeginDrag={onScrollBeginDrag}
      onScrollEndDrag={onScrollEndDrag}
      onMomentumScrollEnd={onMomentumScrollEnd}
      onScroll={onScroll}
      scrollEventThrottle={16}
      contentContainerStyle={{
        paddingTop: top,
        paddingBottom: bottom,
        paddingHorizontal: windowWidth >= 768 ? Math.max(24, Math.round((windowWidth - 720) / 2)) : 18,
      }}
      ListHeaderComponent={header}
      ListFooterComponent={footer}
    />
  );

  return (
    <View style={styles.root}>
      {gesture ? (
        <GestureDetector gesture={gesture}>
          <View style={styles.root}>{list}</View>
        </GestureDetector>
      ) : (
        list
      )}
      {(pinching || Math.abs(zoom - 1) >= 0.03) && (
        <Pressable
          testID="freeroam-zoom-pill"
          accessibilityRole="button"
          accessibilityLabel="Reset freeroam zoom"
          onPress={resetZoom}
          style={[
            styles.zoomPill,
            { top: top + 4, backgroundColor: j.surface, borderColor: j.outline, shadowColor: j.ink },
          ]}
        >
          <Text style={[styles.zoomPillText, { color: j.ink }]}>
            {`${Math.round(zoom * 100)}%`}
            {zoom !== 1 ? <Text style={{ color: j.accent }}> · Reset</Text> : null}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  chunkWrap: {
    paddingVertical: 8,
  },
  flowParagraph: {
    writingDirection: 'rtl',
    textAlign: 'right',
  },
  medallion: {
    fontWeight: '600',
  },
  translationBlock: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  translationLine: {
    textAlign: 'left',
  },
  zoomPill: {
    position: 'absolute',
    right: 16,
    zIndex: 25,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOpacity: 0.14,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  zoomPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
