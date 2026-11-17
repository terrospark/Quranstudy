import { useQuery, useQueries } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Animated, {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import {
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type LayoutChangeEvent,
  type ViewStyle,
} from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { api } from '../../api/client';
import { versesByPageQuery } from '../../api/queries';
import type { Chapter, Verse } from '../../api/types';
import { config } from '../../config';
import { usePlayer } from '../../audio/player';
import { useJariya } from '../../theme/theme';
import { useUserHighlights } from './userHighlights';
import { markStyle, verseHighlight } from './highlight';
import { useReaderSettings } from './readerSettings';
import {
  clampMushafPage,
  juzForPage,
  pageForRtlIndex,
  pagerWindow,
  proportionalWordBoxes,
  shouldAutoTurn,
  type GeometryBand,
  type ProportionalWord,
} from './pageIndex';

const PAGE_INDICES = Array.from({ length: 604 }, (_, i) => i);
const EMPTY_VERSES: Verse[] = [];
const EMPTY_BANDS: GeometryBand[] = [];

interface Geometry {
  lines: GeometryBand[];
}

interface Props {
  initialPage: number;
  requestedPage: number | null;
  clearPageJumpRequest: () => void;
  chapters: readonly Chapter[];
  playingPage: number | null;
  isPlaying: boolean;
  pageChanged: (page: number) => void;
  toggleChrome: () => void;
  chromeHidden: boolean;
}

function parseGeometry(value: unknown): Geometry | null {
  if (!value || typeof value !== 'object' || !Array.isArray((value as { lines?: unknown }).lines)) return null;
  const lines = (value as { lines: unknown[] }).lines.filter(
    (line): line is GeometryBand =>
      !!line && typeof line === 'object' &&
      ['top', 'bottom', 'left', 'right'].every((key) => {
        const n = (line as Record<string, unknown>)[key];
        return typeof n === 'number' && n >= 0 && n <= 1;
      }),
  );
  return lines.length === 15 ? { lines } : null;
}

function wordsForPage(verses: readonly Verse[]): ProportionalWord[] {
  return verses.flatMap((verse) =>
    verse.words
      .filter((word) => word.charType === 'word' && word.lineNumber > 0)
      .map((word) => ({
        location: word.location,
        verseKey: verse.verseKey,
        text: word.textUthmani,
        lineNumber: word.lineNumber,
      })),
  );
}

export function MadinahPager({
  initialPage,
  requestedPage,
  clearPageJumpRequest,
  chapters,
  playingPage,
  isPlaying,
  pageChanged,
  toggleChrome,
  chromeHidden,
}: Props) {
  const j = useJariya();
  const { width, height } = useWindowDimensions();
  const list = useRef<FlatList<number>>(null);
  const scrollX = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollX.value = event.contentOffset.x;
  });
  const [localPage, setPage] = useState(clampMushafPage(initialPage));
  const page = clampMushafPage(requestedPage ?? localPage);
  const [unavailablePages, setUnavailablePages] = useState<number[]>([]);
  const [imageSize, setImageSize] = useState<{ width: number; height: number } | null>(null);
  const [imageFrame, setImageFrame] = useState({ width: 0, height: 0 });
  const editionStyle = useReaderSettings((s) => s.readerStyle);
  const highlightStyle = useReaderSettings((s) => s.highlightStyle);
  const glowColour = useReaderSettings((s) => s.glowColour);
  const selectedMarks = useUserHighlights((s) => s.words);
  const selectedAyahs = useUserHighlights((s) => s.ayahs);
  const playerChapter = usePlayer((s) => s.chapter);
  const playerVerse = usePlayer((s) => s.verseKey);
  const playerWord = usePlayer((s) => s.word);
  const textQueries = useQueries({
    queries: pagerWindow(page).map((n) => versesByPageQuery(n)),
  });
  const currentIndex = pagerWindow(page).indexOf(page);
  const verses = textQueries[currentIndex]?.data ?? EMPTY_VERSES;
  const geometryQuery = useQuery({
    queryKey: ['mushaf-geometry', page],
    staleTime: Infinity,
    gcTime: 1000 * 60 * 30,
    queryFn: async ({ signal }) => parseGeometry(await api(`/mushaf/geometry/${page}`, { signal })),
  });
  const bands = geometryQuery.data?.lines ?? EMPTY_BANDS;
  // Ink projection can also count a surah banner or bismillah; API line numbers exclude those.
  // Band-to-line alignment is therefore approximate; missing/misaligned geometry simply gives no hit boxes.
  const boxes = useMemo(() => proportionalWordBoxes(wordsForPage(verses), bands), [verses, bands]);
  const playerKey = playerVerse ?? '';
  const currentLocation = playerChapter && playerKey && playerWord
    ? `${playerKey}:${playerWord}`
    : null;
  const follow = verseHighlight(j, editionStyle, highlightStyle, glowColour);
  const marks = markStyle(j, editionStyle, glowColour);
  const lead = chapters
    .filter((chapter) => chapter.firstPage <= page)
    .sort((a, b) => b.firstPage - a.firstPage)[0];

  const setCurrentPage = useCallback((next: number) => {
    const safe = clampMushafPage(next);
    setPage(safe);
    pageChanged(safe);
  }, [pageChanged]);
  const prefetchNear = useCallback((target: number) => {
    Image.prefetch(`${config.apiBaseUrl}/mushaf/pages/${target}.jpg`).catch(() => undefined);
    Image.prefetch(`${config.apiBaseUrl}/mushaf/pages/${clampMushafPage(target + 1)}.jpg`).catch(() => undefined);
    Image.prefetch(`${config.apiBaseUrl}/mushaf/pages/${clampMushafPage(target - 1)}.jpg`).catch(() => undefined);
  }, []);
  useEffect(() => {
    prefetchNear(page);
  }, [page, prefetchNear]);

  useEffect(() => {
    if (shouldAutoTurn(page, playingPage, isPlaying) && playingPage !== null) {
      const target = clampMushafPage(playingPage);
      list.current?.scrollToOffset({ offset: (target - 1) * width, animated: true });
    }
  }, [page, playingPage, isPlaying, width]);

  useEffect(() => {
    list.current?.scrollToOffset({ offset: (page - 1) * width, animated: false });
  }, [width, page]);

  useEffect(() => {
    if (requestedPage === null) return;
    const target = clampMushafPage(requestedPage);
    list.current?.scrollToOffset({ offset: (target - 1) * width, animated: true });
    if (target === localPage) clearPageJumpRequest();
  }, [requestedPage, width, localPage, clearPageJumpRequest]);

  const onMomentumScrollEnd = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const index = Math.round(event.nativeEvent.contentOffset.x / Math.max(1, width));
    setCurrentPage(pageForRtlIndex(index));
    clearPageJumpRequest();
    setImageSize(null);
  }, [setCurrentPage, width, clearPageJumpRequest, setImageSize]);

  const renderItem = useCallback(({ item: index }: { item: number }) => {
    const itemPage = pageForRtlIndex(index);
    const visible = Math.abs(itemPage - page) <= 2;
    if (!visible) return <View style={{ width, height }} />;
    const imageUri = `${config.apiBaseUrl}/mushaf/pages/${itemPage}.jpg`;
    const current = itemPage === page;
    const imageRect = imageSize && imageFrame.width && imageFrame.height
      ? fitImageRect(imageFrame.width, imageFrame.height, imageSize.width, imageSize.height)
      : null;
    const itemBands = current ? bands : [];
    const itemBoxes = current ? boxes : [];
    const title = chapters
      .filter((chapter) => chapter.firstPage <= itemPage)
      .sort((a, b) => b.firstPage - a.firstPage)[0]?.nameSimple ?? '';
    return (
      <View style={[styles.page, { width, height, backgroundColor: editionStyle === 'night' ? '#282723' : '#f7f0df' }]}>
        <View style={styles.imageArea}>
          <CurlFrame
            index={index}
            width={width}
            scrollX={scrollX}
            onLayout={(event) => setImageFrame(event.nativeEvent.layout)}
            style={{ shadowColor: editionStyle === 'night' ? '#000' : '#5e4b2c' }}
          >
            <Image
              source={{ uri: imageUri }}
              resizeMode="contain"
              style={StyleSheet.absoluteFill}
              onLoad={(event) => setImageSize(event.nativeEvent.source)}
              onError={() => setUnavailablePages((current) => current.includes(itemPage) ? current : [...current, itemPage])}
              accessibilityIgnoresInvertColors
            />
            <Pressable
              accessibilityLabel={`Madinah Mushaf page ${itemPage}`}
              onPress={toggleChrome}
              style={StyleSheet.absoluteFill}
            />
            {unavailablePages.includes(itemPage) && (
              <View pointerEvents="none" style={styles.missingScan}>
                <Text style={[styles.chromeText, { color: editionStyle === 'night' ? '#e8dfcb' : '#66583d' }]}>
                  Page scan unavailable
                </Text>
              </View>
            )}
            {editionStyle === 'night' && <View pointerEvents="none" style={styles.nightTint} />}
            {imageRect && itemBands.length > 0 && itemBoxes.map((box) => {
              const location = box.location;
              const isCurrent = currentLocation === location;
              const isMarked = selectedMarks.includes(location);
              const ayahMarked = selectedAyahs.includes(box.verseKey);
              return (
                <Pressable
                  key={location}
                  accessibilityRole="button"
                  accessibilityLabel={`Word ${location}`}
                  onPress={() => router.push(`/reader/word?loc=${encodeURIComponent(location)}` as never)}
                  onLongPress={() => router.push(`/reader/ayah?key=${encodeURIComponent(box.verseKey)}` as never)}
                  style={[
                    styles.wordHit,
                    {
                      left: imageRect.left + box.left * imageRect.width,
                      top: imageRect.top + box.top * imageRect.height,
                      width: box.width * imageRect.width,
                      height: box.height * imageRect.height,
                    },
                    ayahMarked && { backgroundColor: marks.band.backgroundColor, borderColor: marks.band.borderColor, borderWidth: 1 },
                    isMarked && { backgroundColor: marks.word.backgroundColor },
                    isCurrent && { backgroundColor: follow.word, borderColor: follow.accent, borderWidth: highlightStyle === 'glow' ? 1 : 0 },
                  ]}
                />
              );
            })}
          </CurlFrame>
        </View>
        {!chromeHidden && <View pointerEvents="none" style={[styles.header, { paddingTop: 4 }]}>
          <Text style={[styles.chromeText, { color: editionStyle === 'night' ? '#e8dfcb' : '#66583d' }]}>Juz’ {juzForPage(itemPage)}</Text>
          <Text style={[styles.chromeText, { color: editionStyle === 'night' ? '#e8dfcb' : '#66583d' }]}>{title}</Text>
        </View>}
        {!chromeHidden && <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Page ${itemPage}. Tap to jump`}
          onPress={() => router.push('/reader/page-jump' as never)}
          style={styles.footer}
        >
          <Text style={[styles.chromeText, { color: editionStyle === 'night' ? '#e8dfcb' : '#66583d' }]}>{itemPage}</Text>
        </Pressable>}
      </View>
    );
  }, [
    width, height, page, imageSize, imageFrame, editionStyle, toggleChrome, scrollX, chromeHidden, chapters, bands, unavailablePages,
    boxes, currentLocation, selectedMarks, selectedAyahs, marks, follow, highlightStyle,
    setImageFrame, setImageSize, setUnavailablePages,
  ]);

  return (
    <FlatList
      ref={list}
      testID="madinah-page-pager"
      horizontal
      inverted
      pagingEnabled
      data={PAGE_INDICES}
      initialScrollIndex={page - 1}
      getItemLayout={(_data, index) => ({ length: width, offset: width * index, index })}
      keyExtractor={(index) => String(pageForRtlIndex(index))}
      renderItem={renderItem}
      onMomentumScrollEnd={onMomentumScrollEnd}
      onScroll={onScroll}
      scrollEventThrottle={16}
      initialNumToRender={3}
      maxToRenderPerBatch={3}
      windowSize={5}
      removeClippedSubviews
      showsHorizontalScrollIndicator={false}
      extraData={[page, imageSize, imageFrame, boxes, currentLocation]}
      accessibilityLabel={`Page ${page}, ${lead?.nameSimple ?? ''}`}
      style={{ flex: 1 }}
    />
  );
}

/** Subtle Reanimated curl-lite: a small spine rotation and shadow as each scan crosses. */
function CurlFrame({
  index,
  width,
  scrollX,
  onLayout,
  style,
  children,
}: {
  index: number;
  width: number;
  scrollX: SharedValue<number>;
  onLayout: (event: LayoutChangeEvent) => void;
  style: ViewStyle;
  children: ReactNode;
}) {
  const animatedStyle = useAnimatedStyle(() => {
    const progress = Math.max(-1, Math.min(1, index - scrollX.value / Math.max(1, width)));
    return {
      transform: [{ perspective: 900 }, { rotateY: `${progress * -5}deg` }],
      shadowOpacity: 0.12 + Math.abs(progress) * 0.1,
    };
  }, [index, width]);
  return (
    <Animated.View onLayout={onLayout} style={[styles.imageFrame, style, animatedStyle]}>
      {children}
    </Animated.View>
  );
}

function fitImageRect(frameWidth: number, frameHeight: number, imageWidth: number, imageHeight: number) {
  const scale = Math.min(frameWidth / imageWidth, frameHeight / imageHeight);
  const width = imageWidth * scale;
  const height = imageHeight * scale;
  return { width, height, left: (frameWidth - width) / 2, top: (frameHeight - height) / 2 };
}

const styles = StyleSheet.create({
  page: { alignItems: 'center', justifyContent: 'center' },
  imageArea: { position: 'absolute', top: 40, bottom: 48, left: 14, right: 14, alignItems: 'center', justifyContent: 'center' },
  imageFrame: { width: '100%', height: '100%', shadowOpacity: 0.17, shadowRadius: 8, shadowOffset: { width: -3, height: 2 }, elevation: 3 },
  nightTint: { ...StyleSheet.absoluteFill, backgroundColor: '#171714', opacity: 0.18 },
  wordHit: { position: 'absolute', borderRadius: 4 },
  missingScan: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: '#88888822' },
  header: { position: 'absolute', top: 6, left: 20, right: 20, flexDirection: 'row', justifyContent: 'space-between' },
  footer: { position: 'absolute', bottom: 8, left: 0, right: 0, alignItems: 'center' },
  chromeText: { fontSize: 13, fontWeight: '600' },
});
