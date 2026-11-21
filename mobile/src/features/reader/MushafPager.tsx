import { router } from 'expo-router';
import { Fragment, forwardRef, memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  FlatList,
  PixelRatio,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Chapter, Verse } from '../../api/types';
import { prefetchAdjacentPages, useChapters, useVersesByPage } from '../../api/queries';
import { queryClient } from '../../api/queryClient';
import { usePlayer } from '../../audio/player';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import type { TafsirReadingStyle } from '../../theme/readingStyles';
import { wordGeometry, snapMushafTypeScale } from './geometry';
import { markStyle, verseHighlight } from './highlight';
import {
  chapterIdOf,
  groupMushafPages,
  lineStartsSurah,
  type MushafPage,
} from './mushafPages';
import {
  MushafLine,
  MushafPageFooter,
  MushafPageLayoutProvider,
  useMushafLayout,
  uthmanicHafsText,
  type MushafMarkStyles,
} from './MushafLines';
import { MushafWidthCalibrator } from './MushafWidthCalibrator';
import { SurahBanner } from './SurahBanner';
import { MUSHAF_GRID_LINES, type MushafPageFit } from './mushafLayout';
import { MUSHAF_HIGHLIGHT_COLOURS, useMushafHighlights } from './mushafHighlights';
import { getMushafStyle } from './mushafStyles';
import { prefetchQcfFonts, useQcfPageFont } from './qcfFont';
import { mushafFace } from './script';
import { useReaderSettings, type HighlightStyle, type Script } from './readerSettings';
import { useBookmarks } from '../../state/bookmarks';

interface MushafPagerProps {
  chapter: number;
  meta: Chapter | undefined;
  /** The opened chapter's verses, for following the recitation and initialVerse resolution. */
  verses: readonly Verse[];
  initialVerse?: number;
  /** Printed page to open at; takes precedence over the verse's own page. */
  initialPage?: number;
  /** Called with the printed page the reader turns to. */
  onPageChange?: (page: number) => void;
  fontScale: number;
  script: Script;
  tajweed: boolean;
  readerStyle: TafsirReadingStyle;
  highlightStyle: HighlightStyle;
  fadeMs: number;
  showBismillah: boolean;
  startingVerseKey: string | null;
  translationId?: number;
  /** Space above the page (safe-area top). */
  top: number;
  /** Space below the page (safe-area bottom). */
  bottom: number;
}

/** Opens a printed page in the book. */
export interface MushafPagerHandle {
  goToPage: (page: number) => void;
}

/** The Madinah Mushaf has 604 printed pages; page numbers are fixed, not computed. */
export const MUSHAF_PAGE_COUNT = 604;
export const PAGE_NUMBERS = Array.from({ length: MUSHAF_PAGE_COUNT }, (_, index) => index + 1);
/** Two-up spreads: each item is a spread number holding pages 2n-1 and 2n. */
const SPREADS = Array.from({ length: MUSHAF_PAGE_COUNT / 2 }, (_, index) => index + 1);
/** A tablet or desktop window shows the book open at two pages; phones in landscape stay single-page. */
export const TWO_UP_MIN_WIDTH = 700;
export const TWO_UP_MIN_HEIGHT = 520;
const SKELETON_ROWS = Array.from({ length: 13 }, (_, i) => i);

export function emptyPage(pageNumber: number): MushafPage {
  return { pageNumber, juzNumber: 0, hizbNumber: 0, lines: [], verseKeys: [], chapterIds: [], firstVerseNumber: 0 };
}

/**
 * The Mushaf as a book: one printed page per screen, swiped smoothly to advance.
 * Pages and KFGQPC QCF V2 page fonts are prefetched ahead of swipes so every page turn feels
 * instant and tactile.
 */
export const MushafPager = forwardRef<MushafPagerHandle, MushafPagerProps>(function MushafPager(props, ref) {
  const {
    chapter,
    meta,
    verses,
    initialVerse,
    initialPage: requestedPage,
    onPageChange,
    script,
    fontScale,
    tajweed,
    showBismillah,
    translationId = 20,
    top,
    bottom,
    ...rest
  } = props;
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const chapters = useChapters()?.data;
  const pageOfVerse = useMemo(
    () => new Map(verses.map((verse) => [verse.verseKey, verse.pageNumber])),
    [verses],
  );
  const initialPage = useMemo(() => {
    if (requestedPage && requestedPage >= 1) return Math.min(MUSHAF_PAGE_COUNT, requestedPage);
    if (initialVerse) {
      const match = verses.find((verse) => verse.verseNumber === initialVerse);
      if (match) return match.pageNumber;
    }
    return meta?.firstPage ?? 1;
  }, [initialVerse, meta?.firstPage, requestedPage, verses]);
  const isLandscape = width > height;
  const twoUp = isLandscape && width >= TWO_UP_MIN_WIDTH && height >= TWO_UP_MIN_HEIGHT;
  const isCompactLandscape = isLandscape && height < 500;
  const pageWidth = twoUp ? Math.floor(width / 2) : width;
  // On phones rotated to landscape, keep single-page text clear of the camera notch / Dynamic Island.
  const horizontalInset = twoUp ? 0 : Math.max(insets.left, insets.right);
  const spreadIndex = useCallback(
    (page: number) => Math.max(0, Math.min((twoUp ? SPREADS.length : MUSHAF_PAGE_COUNT) - 1, twoUp ? Math.floor((page - 1) / 2) : page - 1)),
    [twoUp],
  );
  const currentPageRef = useRef(initialPage);
  const initialIndex = spreadIndex(currentPageRef.current);
  const indexRef = useRef(initialIndex);
  const listRef = useRef<FlatList<number>>(null);
  const prevGeometryRef = useRef({ width, twoUp });

  const warmNeighbours = useCallback(
    (page: number) => {
      if (typeof prefetchAdjacentPages === 'function') prefetchAdjacentPages(page, translationId);
      if (script === 'uthmani' && !tajweed) prefetchQcfFonts(page);
    },
    [script, tajweed, translationId],
  );

  const jumpToPage = useCallback(
    (page: number) => {
      const clampedPage = Math.max(1, Math.min(MUSHAF_PAGE_COUNT, page));
      const target = spreadIndex(clampedPage);
      currentPageRef.current = clampedPage;
      indexRef.current = target;
      onPageChange?.(clampedPage);
      warmNeighbours(clampedPage);
      listRef.current?.scrollToIndex({ index: target, animated: true });
    },
    [onPageChange, spreadIndex, warmNeighbours],
  );
  useImperativeHandle(ref, () => ({ goToPage: jumpToPage }), [jumpToPage]);

  // Keep the open printed page anchored when the device rotates or resizes (iPad Split View / Stage Manager).
  useEffect(() => {
    const prev = prevGeometryRef.current;
    if (prev.width === width && prev.twoUp === twoUp) return;
    prevGeometryRef.current = { width, twoUp };
    const target = spreadIndex(currentPageRef.current);
    indexRef.current = target;
    listRef.current?.scrollToOffset({ offset: target * width, animated: false });
  }, [spreadIndex, twoUp, width]);

  // Report the page we opened at and immediately prefetch adjacent pages & QCF V2 fonts.
  useEffect(() => {
    currentPageRef.current = initialPage;
    indexRef.current = spreadIndex(initialPage);
    onPageChange?.(initialPage);
    warmNeighbours(initialPage);
  }, [initialPage, onPageChange, spreadIndex, warmNeighbours]);

  const registeredPages = useRef(new Map<string, number>());
  const onRegisterVerses = useCallback((pageNum: number, loaded: readonly Verse[]) => {
    for (const v of loaded) {
      registeredPages.current.set(v.verseKey, pageNum);
    }
  }, []);

  const playingVerse = usePlayer((state) => (state.playing && state.verseKey ? state.verseKey : null));

  const maxLines = MUSHAF_GRID_LINES;

  // Full-bleed page height minus only the slim page chrome and footer bar (compact in phone landscape).
  const chromeAllowance = isCompactLandscape ? 50 : 76;
  const blockHeight = useMemo(
    () => Math.max(0, height - top - bottom - chromeAllowance),
    [bottom, chromeAllowance, height, top],
  );
  const [pagerScrollEnabled, setPagerScrollEnabled] = useState(true);

  const pageFontScale = useMemo(() => {
    const geometry = wordGeometry(1, PixelRatio.getFontScale(), script, false);
    const face = mushafFace(script);
    const lineHeight = geometry.arabicFont * face.lineRatio;
    const verticalFit = Math.min(1, blockHeight / Math.max(1, maxLines * lineHeight));
    return snapMushafTypeScale(fontScale * Math.max(verticalFit, 0.55));
  }, [blockHeight, fontScale, maxLines, script]);

  // Turn to the page the recitation reaches, unless the reader is already there.
  useEffect(() => {
    if (!playingVerse) return;
    let page = pageOfVerse.get(playingVerse) ?? registeredPages.current.get(playingVerse);
    if (!page) {
      const current = twoUp ? indexRef.current * 2 + 1 : indexRef.current + 1;
      const candidates = [current, current + 1, current + 2, current - 1];
      for (const p of candidates) {
        if (p < 1 || p > MUSHAF_PAGE_COUNT) continue;
        const cached = queryClient.getQueryData<Verse[]>(['verses-by-page', p, translationId]);
        if (cached?.some((v) => v.verseKey === playingVerse)) {
          page = p;
          break;
        }
      }
    }
    if (!page) return;
    const target = spreadIndex(page);
    if (target === indexRef.current) return;
    indexRef.current = target;
    onPageChange?.(page);
    warmNeighbours(page);
    listRef.current?.scrollToIndex({ index: target, animated: true });
    void haptics.tick();
  }, [onPageChange, pageOfVerse, playingVerse, spreadIndex, translationId, twoUp, warmNeighbours]);

  const onMomentumScrollEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const next = Math.round(event.nativeEvent.contentOffset.x / width);
      const clamped = Math.max(0, Math.min(spreadIndex(MUSHAF_PAGE_COUNT), next));
      if (clamped !== indexRef.current) {
        void haptics.tick();
      }
      indexRef.current = clamped;
      const settledPage = twoUp ? clamped * 2 + 1 : clamped + 1;
      currentPageRef.current = settledPage;
      onPageChange?.(settledPage);
      warmNeighbours(settledPage);
    },
    [onPageChange, spreadIndex, twoUp, warmNeighbours, width],
  );

  // A stable renderItem keeps FlatList from remounting every page on each parent render.
  const {
    readerStyle, highlightStyle, fadeMs, startingVerseKey,
  } = rest as PageSlotProps;
  const renderItem = useCallback(
    ({ item }: { item: number }) => {
      const slot = (pageNumber: number) => (
        <MushafPageSlot
          pageNumber={pageNumber}
          translationId={translationId}
          onRegisterVerses={onRegisterVerses}
          width={pageWidth}
          horizontalInset={horizontalInset}
          chapter={chapter}
          chapters={chapters}
          meta={meta}
          fontScale={pageFontScale}
          script={script}
          tajweed={tajweed}
          showBismillah={showBismillah}
          top={top}
          bottom={bottom}
          blockHeight={blockHeight}
          compact={isCompactLandscape}
          twoUp={twoUp}
          readerStyle={readerStyle}
          highlightStyle={highlightStyle}
          fadeMs={fadeMs}
          startingVerseKey={startingVerseKey}
          onZoomActiveChange={(zoomed) => setPagerScrollEnabled(!zoomed)}
        />
      );
      return twoUp ? (
        // Book order: the odd page sits on the right, as in an open printed Mushaf.
        <View style={[styles.spread, { width }]}>
          {slot(item * 2 - 1)}
          {slot(item * 2)}
        </View>
      ) : slot(item);
    },
    [blockHeight, bottom, chapter, chapters, fadeMs, highlightStyle, horizontalInset, isCompactLandscape, meta, onRegisterVerses, pageFontScale,
      pageWidth, readerStyle, script, showBismillah, startingVerseKey, tajweed, top,
      translationId, twoUp, width],
  );

  // Desktop: the arrows turn pages. Arabic reads right to left, so left advances.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const win = globalThis as unknown as {
      addEventListener?: (type: string, listener: (event: { key?: string; target?: { tagName?: string } }) => void) => void;
      removeEventListener?: (type: string, listener: (event: { key?: string; target?: { tagName?: string } }) => void) => void;
    };
    if (!win.addEventListener) return;
    const onKey = (event: { key?: string; target?: { tagName?: string } }) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      if (event.target?.tagName && /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
      const delta = event.key === 'ArrowLeft' ? 1 : -1;
      const next = Math.max(0, Math.min(spreadIndex(MUSHAF_PAGE_COUNT), indexRef.current + delta));
      if (next === indexRef.current) return;
      jumpToPage(twoUp ? next * 2 + 1 : next + 1);
    };
    win.addEventListener('keydown', onKey);
    return () => win.removeEventListener?.('keydown', onKey);
  }, [jumpToPage, spreadIndex, twoUp]);

  return (
    <View style={styles.pagerRoot}>
      <MushafWidthCalibrator family={mushafFace(script).family} />
      <FlatList
        key={twoUp ? 'two-up' : 'one-up'}
        ref={listRef}
        testID="mushaf-pager"
        style={styles.pager}
        horizontal
        pagingEnabled
        scrollEnabled={pagerScrollEnabled}
        decelerationRate="fast"
        data={twoUp ? SPREADS : PAGE_NUMBERS}
        keyExtractor={(item) => String(item)}
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        initialScrollIndex={initialIndex > 0 ? initialIndex : undefined}
        initialNumToRender={1}
        maxToRenderPerBatch={1}
        windowSize={3}
        removeClippedSubviews={Platform.OS === 'android'}
        onMomentumScrollEnd={onMomentumScrollEnd}
        showsHorizontalScrollIndicator={false}
        renderItem={renderItem}
      />
    </View>
  );
});

interface PageSlotProps extends Omit<PageViewProps, 'page' | 'isLoading'> {
  pageNumber: number;
  translationId: number;
  onRegisterVerses?: (pageNumber: number, verses: readonly Verse[]) => void;
}

/**
 * One printed page, fetched by its number. The page's verses come from the page endpoint, so a
 * page that ends one surah and opens the next is rendered whole.
 */
export const MushafPageSlot = memo(function MushafPageSlot({ pageNumber, translationId, script, onRegisterVerses, ...rest }: PageSlotProps) {
  const query = useVersesByPage(pageNumber, translationId);
  useEffect(() => {
    if (query.data && query.data.length > 0) {
      onRegisterVerses?.(pageNumber, query.data);
    }
  }, [onRegisterVerses, pageNumber, query.data]);
  const page = useMemo(() => {
    const grouped = groupMushafPages(query.data ?? [], script);
    return grouped.find((entry) => entry.pageNumber === pageNumber) ?? emptyPage(pageNumber);
  }, [query.data, pageNumber, script]);
  return <MushafPageView page={page} isLoading={Boolean(query.isLoading && page.lines.length === 0)} script={script} {...rest} />;
});

interface PageViewProps {
  page: MushafPage;
  isLoading?: boolean;
  width: number;
  horizontalInset?: number;
  chapter: number;
  chapters: Chapter[] | undefined;
  meta: Chapter | undefined;
  fontScale: number;
  script: Script;
  tajweed: boolean;
  readerStyle: TafsirReadingStyle;
  highlightStyle: HighlightStyle;
  fadeMs: number;
  showBismillah: boolean;
  startingVerseKey: string | null;
  top: number;
  bottom: number;
  /** Height of the text block; a short page is set on the same block as a full one. */
  blockHeight: number;
  /** Compact chrome heights when a phone is rotated to landscape. */
  compact?: boolean;
  /** Whether two pages are open side-by-side on a tablet/desktop spread. */
  twoUp?: boolean;
  /** Whether per-page pinch/double-tap zoom wrapper is active (disabled in continuous Freeroam mode). */
  zoomEnabled?: boolean;
  /** Called when pinch/double-tap zoom toggles above/back to 1x so the pager locks horizontal swipes while zoomed. */
  onZoomActiveChange?: (zoomed: boolean) => void;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 2.6;
const DOUBLE_TAP_ZOOM = 1.85;

/**
 * Smart pinch-to-zoom, double-tap zoom, and zoomed-pan container for a single Mushaf page.
 * Leaves horizontal swipe-to-turn-page completely untouched at 1× scale.
 */
function MushafZoomSurface({
  width,
  height,
  pageNumber,
  onZoomActiveChange,
  accentColor,
  pillBg,
  pillBorder,
  inkColor,
  topOffset,
  children,
}: {
  width: number;
  height: number;
  pageNumber: number;
  onZoomActiveChange?: (zoomed: boolean) => void;
  accentColor: string;
  pillBg: string;
  pillBorder: string;
  inkColor: string;
  topOffset: number;
  children: ReactNode;
}) {
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedX = useSharedValue(0);
  const savedY = useSharedValue(0);
  const [zoomed, setZoomed] = useState(false);

  const reportZoom = useCallback(
    (isZoomed: boolean) => {
      setZoomed(isZoomed);
      onZoomActiveChange?.(isZoomed);
    },
    [onZoomActiveChange],
  );

  // Reset zoom whenever the page number changes or component unmounts.
  useEffect(() => {
    scale.value = 1;
    savedScale.value = 1;
    translateX.value = 0;
    translateY.value = 0;
    savedX.value = 0;
    savedY.value = 0;
    reportZoom(false);
    return () => onZoomActiveChange?.(false);
  }, [pageNumber, onZoomActiveChange, reportZoom, savedScale, savedX, savedY, scale, translateX, translateY]);

  const resetZoom = useCallback(() => {
    void haptics.tick();
    scale.value = withTiming(1, { duration: 220 });
    savedScale.value = 1;
    translateX.value = withTiming(0, { duration: 220 });
    translateY.value = withTiming(0, { duration: 220 });
    savedX.value = 0;
    savedY.value = 0;
    reportZoom(false);
  }, [reportZoom, savedScale, savedX, savedY, scale, translateX, translateY]);

  const hasGestureBuilder = typeof Gesture?.Pinch === 'function' && typeof Gesture?.Pan === 'function' && typeof Gesture?.Tap === 'function';

  const composedGesture = useMemo(() => {
    if (!hasGestureBuilder) return null;
    const clampX = (x: number, s: number) => {
      'worklet';
      const max = Math.max(0, (width * (s - 1)) / 2);
      return Math.min(max, Math.max(-max, x));
    };
    const clampY = (y: number, s: number) => {
      'worklet';
      const max = Math.max(0, (height * (s - 1)) / 2);
      return Math.min(max, Math.max(-max, y));
    };

    const pinch = Gesture.Pinch()
      .onStart(() => {
        savedScale.value = scale.value;
        savedX.value = translateX.value;
        savedY.value = translateY.value;
      })
      .onUpdate((e) => {
        const next = Math.min(3.0, Math.max(0.85, savedScale.value * e.scale));
        scale.value = next;
        const factor = next / Math.max(0.01, savedScale.value);
        const focalDx = (e.focalX - width / 2) * (1 - factor);
        const focalDy = (e.focalY - height / 2) * (1 - factor);
        translateX.value = clampX(savedX.value * factor + focalDx, Math.max(1, next));
        translateY.value = clampY(savedY.value * factor + focalDy, Math.max(1, next));
      })
      .onEnd(() => {
        if (scale.value < 1.08) {
          scale.value = withSpring(MIN_ZOOM, { damping: 20, stiffness: 220 });
          savedScale.value = MIN_ZOOM;
          translateX.value = withSpring(0, { damping: 20, stiffness: 220 });
          translateY.value = withSpring(0, { damping: 20, stiffness: 220 });
          savedX.value = 0;
          savedY.value = 0;
          runOnJS(reportZoom)(false);
        } else {
          const finalScale = Math.min(MAX_ZOOM, scale.value);
          scale.value = withSpring(finalScale, { damping: 20, stiffness: 220 });
          savedScale.value = finalScale;
          const cx = clampX(translateX.value, finalScale);
          const cy = clampY(translateY.value, finalScale);
          translateX.value = withSpring(cx, { damping: 20, stiffness: 220 });
          translateY.value = withSpring(cy, { damping: 20, stiffness: 220 });
          savedX.value = cx;
          savedY.value = cy;
          runOnJS(reportZoom)(true);
        }
      });

    const pan = Gesture.Pan()
      .minPointers(1)
      .maxPointers(2)
      .manualActivation(true)
      .onTouchesMove((_e, stateManager) => {
        if (scale.value > 1.03) stateManager.activate();
        else stateManager.fail();
      })
      .onStart(() => {
        savedX.value = translateX.value;
        savedY.value = translateY.value;
      })
      .onUpdate((e) => {
        if (scale.value <= 1.03) return;
        translateX.value = clampX(savedX.value + e.translationX, scale.value);
        translateY.value = clampY(savedY.value + e.translationY, scale.value);
      })
      .onEnd(() => {
        savedX.value = translateX.value;
        savedY.value = translateY.value;
      });

    const doubleTap = Gesture.Tap()
      .numberOfTaps(2)
      .maxDistance(20)
      .onEnd((e) => {
        if (scale.value > 1.08) {
          scale.value = withTiming(1, { duration: 220 });
          savedScale.value = 1;
          translateX.value = withTiming(0, { duration: 220 });
          translateY.value = withTiming(0, { duration: 220 });
          savedX.value = 0;
          savedY.value = 0;
          runOnJS(reportZoom)(false);
        } else {
          const target = DOUBLE_TAP_ZOOM;
          const cx = clampX((width / 2 - e.x) * (target - 1), target);
          const cy = clampY((height / 2 - e.y) * (target - 1), target);
          scale.value = withTiming(target, { duration: 220 });
          savedScale.value = target;
          translateX.value = withTiming(cx, { duration: 220 });
          translateY.value = withTiming(cy, { duration: 220 });
          savedX.value = cx;
          savedY.value = cy;
          runOnJS(reportZoom)(true);
        }
      });

    return Gesture.Race(doubleTap, Gesture.Simultaneous(pinch, pan));
  }, [hasGestureBuilder, height, reportZoom, savedScale, savedX, savedY, scale, translateX, translateY, width]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  if (!composedGesture) {
    return <View style={{ flex: 1 }}>{children}</View>;
  }

  return (
    <View style={{ flex: 1 }}>
      <GestureDetector gesture={composedGesture}>
        <Animated.View style={[{ flex: 1 }, animatedStyle]}>
          {children}
        </Animated.View>
      </GestureDetector>
      {zoomed && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reset page zoom"
          onPress={resetZoom}
          style={[
            styles.zoomResetPill,
            { top: topOffset + 4, backgroundColor: pillBg, borderColor: pillBorder },
          ]}
        >
          <Text style={[styles.zoomResetText, { color: inkColor }]}>
            Reset zoom <Text style={{ color: accentColor }}>1×</Text>
          </Text>
        </Pressable>
      )}
    </View>
  );
}

export const MushafPageView = memo(function MushafPageView({
  page,
  isLoading = false,
  width,
  horizontalInset = 0,
  chapter,
  chapters,
  meta,
  fontScale,
  script,
  tajweed,
  readerStyle,
  highlightStyle,
  fadeMs,
  showBismillah,
  startingVerseKey,
  top,
  bottom,
  blockHeight,
  compact = false,
  twoUp = false,
  zoomEnabled = true,
  onZoomActiveChange,
}: PageViewProps) {
  const j = useJariya();
  const { height: windowHeight } = useWindowDimensions();
  const style = getMushafStyle(useReaderSettings((s) => s.mushafStyle));
  const glowColour = useReaderSettings((s) => s.glowColour);
  const words = useMushafHighlights((state) => state.words);
  const ayahs = useMushafHighlights((state) => state.ayahs);
  const toggleAyah = useMushafHighlights((state) => state.toggleAyah);

  // Request the KFGQPC QCF V2 page font when in Uthmani plain mode; falls back smoothly while loading.
  const qcfFamily = useQcfPageFont(page.pageNumber, script === 'uthmani' && !tajweed);

  // Precompute per-page highlight palette and mark tints ONCE instead of 15x in each MushafLine.
  const hl = useMemo(() => verseHighlight(j, 'classic', highlightStyle, glowColour), [j, highlightStyle, glowColour]);
  const markStyles = useMemo(
    () => Object.fromEntries(MUSHAF_HIGHLIGHT_COLOURS.map((c) => [c, markStyle(j, readerStyle, c).word])) as MushafMarkStyles,
    [j, readerStyle],
  );

  const byChapter = useMemo(() => {
    const map = new Map<number, Chapter>();
    chapters?.forEach((entry) => map.set(entry.id, entry));
    if (meta) map.set(meta.id, meta);
    return map;
  }, [chapters, meta]);
  const surahNames = page.chapterIds
    .map((id) => byChapter.get(id)?.nameArabic ?? '')
    .filter(Boolean)
    .join(' · ');
  const userFontScale = useReaderSettings((s) => s.fontScale);
  const horizontalPad = userFontScale > 1
    ? Math.max(4, Math.round(18 - (userFontScale - 1) * 30))
    : 18;
  const face = mushafFace(script);
  const headers = useMemo(() => page.lines.filter((line) => lineStartsSurah(line)).length, [page.lines]);
  const isOddPage = page.pageNumber % 2 === 1;
  const isBookmarked = useBookmarks((s) =>
    s.items.some((item) => item.pageNumber === page.pageNumber || page.verseKeys.includes(item.verseKey)),
  );

  const pageBody = (
    <View
      testID={`mushaf-page-${page.pageNumber}`}
        style={[
          styles.page,
          {
            width,
            paddingTop: top,
            paddingBottom: bottom,
            paddingHorizontal: horizontalInset,
            backgroundColor: style.page,
            ...(twoUp && isOddPage ? { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: `${style.rule}55` } : {}),
          },
        ]}
      >
        {/* Tactile crimson/gold Mushaf bookmark ribbon hanging cleanly below the top header */}
        {isBookmarked && (
          <View
            testID={`mushaf-bookmark-ribbon-${page.pageNumber}`}
            pointerEvents="none"
            style={[
              styles.bookmarkRibbon,
              { top },
              isOddPage ? styles.bookmarkRibbonRight : styles.bookmarkRibbonLeft,
            ]}
          >
            <View style={[styles.bookmarkRibbonBody, { backgroundColor: hl.accent }]} />
            <View style={[styles.bookmarkRibbonTail, { borderTopColor: hl.accent }]} />
          </View>
        )}
      {/* Tactile open-book inner spine shadow along the binding edge */}
      <View
        pointerEvents="none"
        style={[
          styles.spine,
          isOddPage ? styles.spineLeft : styles.spineRight,
          { backgroundColor: style.spine },
        ]}
      />
      <View style={[styles.chrome, compact && styles.chromeCompact, { borderBottomColor: `${style.rule}44` }]}>
        <Text style={[styles.chromeText, { color: style.muted }]}>
          {page.juzNumber > 0
            ? `Juz' ${page.juzNumber}${page.hizbNumber && page.hizbNumber > 0 ? ` · Hizb ${page.hizbNumber}` : ''}`
            : ''}
        </Text>
        <Text
          testID="mushaf-page-surah"
          accessibilityLanguage="ar"
          numberOfLines={1}
          style={[styles.chromeSurah, { color: style.ink }]}
        >
          {surahNames}
        </Text>
      </View>
      {isLoading ? (
        <MushafPageSkeleton tint={style.muted} />
      ) : (
        <MushafPageLayoutProvider
          fontScale={fontScale}
          script={script}
          tajweed={tajweed}
          face={face}
          qcfFamily={qcfFamily}
          items={page.lines}
          blockHeight={blockHeight}
          headers={headers}
          containerWidth={Math.max(0, width - 2 * horizontalPad - 2 * horizontalInset)}
        >
          <MushafPageLines
            page={page}
            chapter={chapter}
            byChapter={byChapter}
            style={style}
            hl={hl}
            markStyles={markStyles}
            showBismillah={showBismillah}
            fontScale={fontScale}
            horizontalPad={horizontalPad}
            script={script}
            tajweed={tajweed}
            readerStyle={readerStyle}
            highlightStyle={highlightStyle}
            fadeMs={fadeMs}
            startingVerseKey={startingVerseKey}
            words={words}
            ayahs={ayahs}
            toggleAyah={toggleAyah}
          />
        </MushafPageLayoutProvider>
      )}
      {/* Reserved strip in normal flow — never floats over the text, so the page number can
          never sit on top of the last line, however many surah panels the page carries. */}
      <View style={[styles.bottomBar, compact && styles.bottomBarCompact]}>
        <MushafPageFooter pageNumber={page.pageNumber} />
      </View>
    </View>
  );

  if (!zoomEnabled) return pageBody;

  return (
    <MushafZoomSurface
      width={width}
      height={windowHeight}
      pageNumber={page.pageNumber}
      onZoomActiveChange={onZoomActiveChange}
      accentColor={hl.accent}
      pillBg={style.pill}
      pillBorder={style.pillBorder}
      inkColor={style.ink}
      topOffset={top}
    >
      {pageBody}
    </MushafZoomSurface>
  );
});

const MushafPageSkeleton = memo(function MushafPageSkeleton({ tint }: { tint: string }) {
  return (
    <View style={styles.skeletonWrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {SKELETON_ROWS.map((row) => (
        <View
          key={row}
          style={[
            styles.skeletonBar,
            {
              backgroundColor: tint,
              width: row === 0 || row === SKELETON_ROWS.length - 1 ? '76%' : '100%',
            },
          ]}
        />
      ))}
    </View>
  );
});

/**
 * Finds the surah ID whose opening word (`c:1:1`) begins on `line`, or falls back to the line's
 * first verse key. Ensures that even if a line ever shared tokens from two surahs, the banner
 * always names the surah that actually starts on that line.
 */
function startingSurahIdOf(line: { tokens: readonly { marker: boolean; verseNumber: number; key: string; verseKey: string }[]; verseKeys: readonly string[] }, fallbackChapter: number): number {
  const startToken = line.tokens.find((t) => !t.marker && t.verseNumber === 1 && t.key.endsWith(':1:1'));
  if (startToken) return chapterIdOf(startToken.verseKey);
  return chapterIdOf(line.verseKeys[0] ?? `${fallbackChapter}:1`);
}

/**
 * The page's lines, set on the printed grid: the fit decides the size, the word gap and the
 * leading, so every page carries the same block no matter how many lines it holds.
 */
const MushafPageLines = memo(function MushafPageLines({
  page,
  chapter,
  byChapter,
  style,
  hl,
  markStyles,
  showBismillah,
  fontScale,
  horizontalPad = 18,
  script,
  tajweed,
  readerStyle,
  highlightStyle,
  fadeMs,
  startingVerseKey,
  words,
  ayahs,
  toggleAyah,
}: {
  page: MushafPage;
  chapter: number;
  byChapter: Map<number, Chapter>;
  style: ReturnType<typeof getMushafStyle>;
  hl: ReturnType<typeof verseHighlight>;
  markStyles: MushafMarkStyles;
  showBismillah: boolean;
  fontScale: number;
  horizontalPad?: number;
  script: Script;
  tajweed: boolean;
  readerStyle: TafsirReadingStyle;
  highlightStyle: HighlightStyle;
  fadeMs: number;
  startingVerseKey: string | null;
  words: ReturnType<typeof useMushafHighlights.getState>['words'];
  ayahs: ReturnType<typeof useMushafHighlights.getState>['ayahs'];
  toggleAyah: (verseKey: string) => void;
}) {
  const fit = useMushafLayout()?.pageFit(page.pageNumber) ?? null;
  // Subscribe once per page and scope `activeWordKey` strictly to the line holding the active
  // verse so the other 14 lines skip re-rendering on every recitation word tick.
  const activeWordKey = usePlayer((s) => (s.verseKey !== null && s.word !== null ? `${s.verseKey}:${s.word}` : null));
  const activeVerseKey = activeWordKey ? activeWordKey.slice(0, activeWordKey.lastIndexOf(':')) : null;

  return (
    <View style={[styles.lines, { gap: fit?.leading ?? 0, paddingHorizontal: horizontalPad }]}>
      {page.lines.map((line) => {
        const startsSurah = lineStartsSurah(line);
        const surahId = startingSurahIdOf(line, chapter);
        const surahMeta = byChapter.get(surahId);
        const lineActiveWordKey = activeVerseKey && line.verseKeys.includes(activeVerseKey) ? activeWordKey : null;
        return (
          <Fragment key={line.key}>
            {startsSurah && (
              <MushafSurahPanel
                chapter={surahMeta}
                chapterId={surahId}
                showBismillah={surahId !== 1 && surahId !== 9 && (surahMeta?.bismillahPre ?? showBismillah)}
                fit={fit}
                family={mushafFace(script).family}
                script={script}
                style={style}
              />
            )}
            <MushafLine
              item={line}
              fontScale={fontScale}
              script={script}
              tajweed={tajweed}
              readerStyle={readerStyle}
              highlightStyle={highlightStyle}
              fadeMs={fadeMs}
              startingVerseKey={startingVerseKey}
              marks={words}
              ayahMarks={ayahs}
              onMarkerPress={toggleAyah}
              medallionColor={style.medallion}
              activeWordKey={lineActiveWordKey}
              mushafStyle={style}
              hl={hl}
              markStyles={markStyles}
            />
          </Fragment>
        );
      })}
    </View>
  );
});

const MUSHAF_BISMILLAH = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ';
const MUSHAF_BISMILLAH_IMLAEI = 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ';
const MUSHAF_BISMILLAH_INDOPAK = 'بِسۡمِ اللّٰهِ الرَّحۡمٰنِ الرَّحِيۡمِ';
/** The print writes the surah heading with the word "سورة", matching the reference Mushaf. */
const SURAH_BANNER_PREFIX = 'سُورَةُ ';

function bismillahForScript(script: Script, family: string): string {
  if (script === 'indopak') return MUSHAF_BISMILLAH_INDOPAK;
  if (script === 'imlaei') return MUSHAF_BISMILLAH_IMLAEI;
  if (family === 'UthmanicHafs') return uthmanicHafsText(MUSHAF_BISMILLAH);
  return MUSHAF_BISMILLAH;
}

/**
 * A surah's panel on the printed page. It takes exactly the share of the grid the fit reserved
 * for it, so the banner and the basmala can never push the page's lines past the page foot.
 */
const MushafSurahPanel = memo(function MushafSurahPanel({
  chapter,
  chapterId,
  showBismillah,
  fit,
  family,
  script = 'uthmani',
  style,
}: {
  chapter: Chapter | undefined;
  chapterId: number;
  showBismillah: boolean;
  fit: MushafPageFit | null;
  family: string;
  script?: Script;
  style: ReturnType<typeof getMushafStyle>;
}) {
  const lineBox = fit?.lineBox ?? 34;
  const headerBox = fit?.headerBox ?? Math.round(lineBox * 2.65);
  const fontSize = fit?.fontSize ?? 20;
  // Keep banner + basmala strictly inside headerBox with breathing room so neither ever clips or overlaps the first ayah line.
  const banner = showBismillah
    ? Math.max(24, Math.min(Math.round(lineBox * 1.15), Math.round(headerBox * 0.48)))
    : Math.max(26, Math.min(Math.round(lineBox * 1.24), Math.round(headerBox * 0.72)));
  const basmalaLineHeight = Math.max(18, Math.min(Math.round(lineBox * 0.96), headerBox - banner - 2));
  const basmalaFontSize = Math.min(fontSize * 1.02, 23, Math.round(basmalaLineHeight * 0.78));
  return (
    <View
      testID="mushaf-chapter-header"
      style={{
        height: fit?.headerBox,
        flexShrink: 0,
        justifyContent: showBismillah ? 'space-evenly' : 'center',
        overflow: 'hidden',
        paddingVertical: 1,
      }}
    >
      <SurahBanner
        name={`${SURAH_BANNER_PREFIX}${chapter?.nameArabic ?? chapterId}`}
        style={style}
        height={banner}
        revelationPlace={chapter?.revelationPlace}
        versesCount={chapter?.versesCount}
        onPress={() => {
          void haptics.select();
          router.push('/reader/map');
        }}
      />
      {showBismillah && (
        <Text
          accessibilityLanguage="ar"
          allowFontScaling={false}
          numberOfLines={1}
          style={{
            fontFamily: family,
            fontSize: basmalaFontSize,
            lineHeight: basmalaLineHeight,
            textAlign: 'center',
            writingDirection: 'rtl',
            color: style.ink,
            includeFontPadding: false,
          }}
        >
          {bismillahForScript(script, family)}
        </Text>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  pagerRoot: { flex: 1, overflow: 'hidden' },
  pager: { flex: 1 },
  spread: { height: '100%', flexDirection: 'row-reverse' },
  page: { height: '100%', overflow: 'hidden' },
  spine: { position: 'absolute', top: 0, bottom: 0, width: 5, zIndex: 1 },
  spineLeft: { left: 0 },
  spineRight: { right: 0 },
  bookmarkRibbon: {
    position: 'absolute',
    zIndex: 4,
    alignItems: 'center',
  },
  zoomResetPill: {
    position: 'absolute',
    right: 16,
    zIndex: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  zoomResetText: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 12,
  },
  bookmarkRibbonLeft: { left: 26 },
  bookmarkRibbonRight: { right: 26 },
  bookmarkRibbonBody: {
    width: 14,
    height: 28,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    opacity: 0.9,
  },
  bookmarkRibbonTail: {
    width: 0,
    height: 0,
    borderLeftWidth: 7,
    borderRightWidth: 7,
    borderTopWidth: 6,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    opacity: 0.9,
  },
  chrome: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingBottom: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginBottom: 4,
    minHeight: 26,
  },
  chromeCompact: {
    paddingBottom: 2,
    marginBottom: 2,
    minHeight: 20,
  },
  chromeText: { fontSize: 11.5, fontFamily: 'Inter-Medium', letterSpacing: 0.2 },
  chromeSurah: {
    flex: 1,
    minWidth: 0,
    textAlign: 'right',
    writingDirection: 'rtl',
    paddingLeft: 12,
    fontSize: 13.5,
    fontFamily: 'NotoKufiArabic-SemiBold',
  },
  lines: { flex: 1, paddingHorizontal: 18, justifyContent: 'center', overflow: 'hidden' },
  bottomBar: { height: 36, justifyContent: 'center' },
  bottomBarCompact: { height: 24 },
  skeletonWrap: { flex: 1, paddingHorizontal: 22, justifyContent: 'space-evenly', alignItems: 'center' },
  skeletonBar: { height: 14, borderRadius: 7, opacity: 0.14 },
});
