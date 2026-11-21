import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  FlatList,
  PixelRatio,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ListRenderItemInfo,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDecay,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { prefetchAdjacentPages, useChapters } from '../../api/queries';
import { queryClient } from '../../api/queryClient';
import type { Chapter, Verse } from '../../api/types';
import { usePlayer } from '../../audio/player';
import { haptics } from '../../haptics';
import type { TafsirReadingStyle } from '../../theme/readingStyles';
import { wordGeometry, snapMushafTypeScale } from './geometry';
import { MUSHAF_GRID_LINES } from './mushafLayout';
import {
  MUSHAF_PAGE_COUNT,
  MushafPageSlot,
  PAGE_NUMBERS,
  type MushafPagerHandle,
} from './MushafPager';
import { MushafWidthCalibrator } from './MushafWidthCalibrator';
import { getMushafStyle } from './mushafStyles';
import { prefetchQcfFonts } from './qcfFont';
import { useReaderSettings, type HighlightStyle, type Script } from './readerSettings';
import { mushafFace } from './script';

interface MushafFreeroamProps {
  chapter: number;
  meta: Chapter | undefined;
  verses: readonly Verse[];
  initialVerse?: number;
  initialPage?: number;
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
  top: number;
  bottom: number;
}

const MIN_ZOOM = 1;
const RUBBER_MIN_ZOOM = 0.85;
const MAX_ZOOM = 3.5;
const DOUBLE_TAP_ZOOM = 2.0;

/**
 * Quran Majeed-style Freeroam Mushaf mode:
 * Continuous vertical canvas across all 604 Madinah Mushaf pages with focal-point pinch zoom,
 * double-tap zoom, and inertial 2D panning across lines and pages.
 */
export const MushafFreeroam = forwardRef<MushafPagerHandle, MushafFreeroamProps>(function MushafFreeroam(props, ref) {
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
    readerStyle,
    highlightStyle,
    fadeMs,
    showBismillah,
    startingVerseKey,
    translationId = 20,
    top,
    bottom,
  } = props;

  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const chapters = useChapters()?.data;
  const pageHeight = Math.max(1, height);
  const horizontalInset = Math.max(insets.left, insets.right);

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

  const currentPageRef = useRef(initialPage);
  const listRef = useRef<FlatList<number>>(null);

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
      currentPageRef.current = clampedPage;
      onPageChange?.(clampedPage);
      warmNeighbours(clampedPage);
      listRef.current?.scrollToIndex({ index: clampedPage - 1, animated: true });
    },
    [onPageChange, warmNeighbours],
  );
  useImperativeHandle(ref, () => ({ goToPage: jumpToPage }), [jumpToPage]);

  useEffect(() => {
    currentPageRef.current = initialPage;
    onPageChange?.(initialPage);
    warmNeighbours(initialPage);
  }, [initialPage, onPageChange, warmNeighbours]);

  const registeredPages = useRef(new Map<string, number>());
  const onRegisterVerses = useCallback((pageNum: number, loaded: readonly Verse[]) => {
    for (const v of loaded) {
      registeredPages.current.set(v.verseKey, pageNum);
    }
  }, []);

  const playingVerse = usePlayer((state) => (state.playing && state.verseKey ? state.verseKey : null));
  useEffect(() => {
    if (!playingVerse) return;
    let page = pageOfVerse.get(playingVerse) ?? registeredPages.current.get(playingVerse);
    if (!page) {
      const current = currentPageRef.current;
      for (const p of [current, current + 1, current + 2, current - 1]) {
        if (p < 1 || p > MUSHAF_PAGE_COUNT) continue;
        const cached = queryClient.getQueryData<Verse[]>(['verses-by-page', p, translationId]);
        if (cached?.some((v) => v.verseKey === playingVerse)) {
          page = p;
          break;
        }
      }
    }
    if (!page || page === currentPageRef.current) return;
    currentPageRef.current = page;
    onPageChange?.(page);
    warmNeighbours(page);
    listRef.current?.scrollToIndex({ index: page - 1, animated: true });
    void haptics.tick();
  }, [onPageChange, pageOfVerse, playingVerse, translationId, warmNeighbours]);

  const isCompactLandscape = width > height && height < 500;
  const chromeAllowance = isCompactLandscape ? 50 : 76;
  const blockHeight = useMemo(
    () => Math.max(0, height - top - bottom - chromeAllowance),
    [bottom, chromeAllowance, height, top],
  );
  const pageFontScale = useMemo(() => {
    const geometry = wordGeometry(1, PixelRatio.getFontScale(), script, false);
    const face = mushafFace(script);
    const lineHeight = geometry.arabicFont * face.lineRatio;
    const verticalFit = Math.min(1, blockHeight / Math.max(1, MUSHAF_GRID_LINES * lineHeight));
    return snapMushafTypeScale(fontScale * Math.max(verticalFit, 0.55));
  }, [blockHeight, fontScale, script]);

  const style = getMushafStyle(useReaderSettings((s) => s.mushafStyle));

  // 2D Freeroam zoom state
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedX = useSharedValue(0);
  const savedY = useSharedValue(0);
  const [zoomScaleDisplay, setZoomScaleDisplay] = useState<number>(1);
  const lastZoomStateRef = useRef(1);

  const reportScale = useCallback((nextScale: number) => {
    const rounded = nextScale <= 1.03 ? 1 : Math.round(nextScale * 10) / 10;
    if (rounded !== lastZoomStateRef.current) {
      lastZoomStateRef.current = rounded;
      setZoomScaleDisplay(rounded);
    }
  }, []);

  const resetZoom = useCallback(() => {
    void haptics.tick();
    scale.value = withSpring(1, { damping: 20, stiffness: 220 });
    savedScale.value = 1;
    translateX.value = withSpring(0, { damping: 20, stiffness: 220 });
    translateY.value = withSpring(0, { damping: 20, stiffness: 220 });
    savedX.value = 0;
    savedY.value = 0;
    reportScale(1);
  }, [reportScale, savedScale, savedX, savedY, scale, translateX, translateY]);

  const hasGestureBuilder =
    typeof Gesture?.Pinch === 'function'
    && typeof Gesture?.Pan === 'function'
    && typeof Gesture?.Tap === 'function'
    && typeof Gesture?.Native === 'function';

  const composedGesture = useMemo(() => {
    if (!hasGestureBuilder) return null;

    const clampX = (x: number, s: number) => {
      'worklet';
      const max = Math.max(0, (width * (s - 1)) / 2);
      return Math.min(max, Math.max(-max, x));
    };
    const clampY = (y: number, s: number) => {
      'worklet';
      const max = Math.max(0, (pageHeight * (s - 1)) / 2);
      return Math.min(max, Math.max(-max, y));
    };

    const nativeScroll = Gesture.Native();

    const pinch = Gesture.Pinch()
      .onStart(() => {
        savedScale.value = scale.value;
        savedX.value = translateX.value;
        savedY.value = translateY.value;
      })
      .onUpdate((e) => {
        const next = Math.min(MAX_ZOOM, Math.max(RUBBER_MIN_ZOOM, savedScale.value * e.scale));
        scale.value = next;
        const factor = next / Math.max(0.01, savedScale.value);
        const focalDx = (e.focalX - width / 2) * (1 - factor);
        const focalDy = (e.focalY - pageHeight / 2) * (1 - factor);
        translateX.value = clampX(savedX.value * factor + focalDx, Math.max(1, next));
        translateY.value = clampY(savedY.value * factor + focalDy, Math.max(1, next));
        runOnJS(reportScale)(next);
      })
      .onEnd(() => {
        if (scale.value < 1.06) {
          scale.value = withSpring(MIN_ZOOM, { damping: 20, stiffness: 220 });
          savedScale.value = MIN_ZOOM;
          translateX.value = withSpring(0, { damping: 20, stiffness: 220 });
          translateY.value = withSpring(0, { damping: 20, stiffness: 220 });
          savedX.value = 0;
          savedY.value = 0;
          runOnJS(reportScale)(1);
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
          runOnJS(reportScale)(finalScale);
        }
      });

    // Horizontal + local-Y freeroam pan with inertia while zoomed; simultaneous with FlatList vertical scroll.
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
      .onEnd((e) => {
        if (scale.value <= 1.03) return;
        const maxX = Math.max(0, (width * (scale.value - 1)) / 2);
        const maxY = Math.max(0, (pageHeight * (scale.value - 1)) / 2);
        translateX.value = withDecay({
          velocity: e.velocityX,
          clamp: [-maxX, maxX],
          deceleration: 0.994,
        });
        translateY.value = withDecay({
          velocity: e.velocityY * 0.35,
          clamp: [-maxY, maxY],
          deceleration: 0.992,
        });
        savedX.value = clampX(translateX.value, scale.value);
        savedY.value = clampY(translateY.value, scale.value);
      });

    const doubleTap = Gesture.Tap()
      .numberOfTaps(2)
      .maxDistance(24)
      .onEnd((e) => {
        if (scale.value > 1.08) {
          scale.value = withSpring(1, { damping: 20, stiffness: 220 });
          savedScale.value = 1;
          translateX.value = withSpring(0, { damping: 20, stiffness: 220 });
          translateY.value = withSpring(0, { damping: 20, stiffness: 220 });
          savedX.value = 0;
          savedY.value = 0;
          runOnJS(reportScale)(1);
        } else {
          const target = DOUBLE_TAP_ZOOM;
          const cx = clampX((width / 2 - e.x) * (target - 1), target);
          const cy = clampY((pageHeight / 2 - e.y) * (target - 1), target);
          scale.value = withSpring(target, { damping: 20, stiffness: 220 });
          savedScale.value = target;
          translateX.value = withSpring(cx, { damping: 20, stiffness: 220 });
          translateY.value = withSpring(cy, { damping: 20, stiffness: 220 });
          savedX.value = cx;
          savedY.value = cy;
          runOnJS(reportScale)(target);
        }
      });

    return Gesture.Simultaneous(nativeScroll, Gesture.Race(doubleTap, Gesture.Simultaneous(pinch, pan)));
  }, [hasGestureBuilder, pageHeight, reportScale, savedScale, savedX, savedY, scale, translateX, translateY, width]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  const onMomentumScrollEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const next = Math.round(event.nativeEvent.contentOffset.y / pageHeight) + 1;
      const clamped = Math.max(1, Math.min(MUSHAF_PAGE_COUNT, next));
      if (clamped !== currentPageRef.current) {
        currentPageRef.current = clamped;
        onPageChange?.(clamped);
        warmNeighbours(clamped);
      }
    },
    [onPageChange, pageHeight, warmNeighbours],
  );

  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ReadonlyArray<{ item: unknown }> }) => {
    const first = viewableItems.find((v) => typeof v.item === 'number')?.item;
    if (typeof first === 'number' && first !== currentPageRef.current) {
      currentPageRef.current = first;
      onPageChange?.(first);
      warmNeighbours(first);
    }
  }).current;
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 55 }).current;

  const renderPage = useCallback(
    ({ item: pageNumber }: ListRenderItemInfo<number>) => (
      <View style={[styles.pageSlot, { height: pageHeight, width }]}>
        <MushafPageSlot
          pageNumber={pageNumber}
          translationId={translationId}
          onRegisterVerses={onRegisterVerses}
          width={width}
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
          twoUp={false}
          zoomEnabled={false}
          readerStyle={readerStyle}
          highlightStyle={highlightStyle}
          fadeMs={fadeMs}
          startingVerseKey={startingVerseKey}
        />
        <View style={[styles.pageDivider, { backgroundColor: style.pillBorder }]} />
      </View>
    ),
    [
      blockHeight,
      bottom,
      chapter,
      chapters,
      fadeMs,
      highlightStyle,
      horizontalInset,
      isCompactLandscape,
      meta,
      onRegisterVerses,
      pageFontScale,
      pageHeight,
      readerStyle,
      script,
      showBismillah,
      startingVerseKey,
      style.pillBorder,
      tajweed,
      top,
      translationId,
      width,
    ],
  );

  const getItemLayout = useCallback(
    (_: ArrayLike<number> | null | undefined, index: number) => ({
      length: pageHeight,
      offset: pageHeight * index,
      index,
    }),
    [pageHeight],
  );

  const list = (
    <FlatList
      ref={listRef}
      testID="mushaf-freeroam"
      data={PAGE_NUMBERS}
      keyExtractor={(pageNumber) => String(pageNumber)}
      renderItem={renderPage}
      initialScrollIndex={Math.max(0, initialPage - 1)}
      getItemLayout={getItemLayout}
      initialNumToRender={3}
      maxToRenderPerBatch={2}
      windowSize={5}
      showsVerticalScrollIndicator={false}
      onMomentumScrollEnd={onMomentumScrollEnd}
      onViewableItemsChanged={onViewableItemsChanged}
      viewabilityConfig={viewabilityConfig}
      onScrollToIndexFailed={({ index }) => {
        listRef.current?.scrollToOffset({ offset: index * pageHeight, animated: false });
      }}
    />
  );

  return (
    <View style={[styles.root, { backgroundColor: style.page }]}>
      <MushafWidthCalibrator family={mushafFace(script).family} />
      {composedGesture ? (
        <GestureDetector gesture={composedGesture}>
          <Animated.View style={[styles.root, animatedStyle]}>
            {list}
          </Animated.View>
        </GestureDetector>
      ) : (
        list
      )}
      {zoomScaleDisplay > 1.03 && (
        <Pressable
          testID="freeroam-zoom-pill"
          accessibilityRole="button"
          accessibilityLabel="Reset freeroam zoom"
          onPress={resetZoom}
          style={[
            styles.zoomPill,
            { top: top + 4, backgroundColor: style.pill, borderColor: style.pillBorder },
          ]}
        >
          <Text style={[styles.zoomPillText, { color: style.ink }]}>
            {`${zoomScaleDisplay.toFixed(1)}× · `}
            <Text style={{ color: style.medallion }}>Reset</Text>
          </Text>
        </Pressable>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  root: {
    flex: 1,
    overflow: 'hidden',
  },
  pageSlot: {
    position: 'relative',
  },
  pageDivider: {
    position: 'absolute',
    left: 24,
    right: 24,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
  zoomPill: {
    position: 'absolute',
    right: 16,
    zIndex: 25,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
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
