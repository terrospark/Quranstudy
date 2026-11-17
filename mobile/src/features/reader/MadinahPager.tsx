import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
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
import type { HighlightStyle } from './readerSettings';
import {
  clampMushafPage,
  juzForPage,
  pageForRtlIndex,
  pageForRtlOffset,
  pagerWindow,
  proportionalWordBoxes,
  rtlOffsetForPage,
  shouldAutoTurn,
  type GeometryBand,
  type ProportionalWord,
  type ProportionalWordBox,
} from './pageIndex';

const PAGE_INDICES = Array.from({ length: 604 }, (_, i) => i);
const EMPTY_VERSES: Verse[] = [];
const EMPTY_BANDS: GeometryBand[] = [];
const EMPTY_BOXES: ProportionalWordBox[] = [];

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

interface ImageSize {
  width: number;
  height: number;
}

interface OverlayProps {
  bands: GeometryBand[];
  boxes: ProportionalWordBox[];
  currentLocation: string | null;
  selectedMarks: string[];
  selectedAyahs: string[];
  marks: ReturnType<typeof markStyle>;
  follow: ReturnType<typeof verseHighlight>;
  highlightStyle: HighlightStyle;
}

interface PageRenderInput {
  page: number;
  width: number;
  height: number;
  editionStyle: string;
  toggleChrome: () => void;
  chromeHidden: boolean;
  titleByPage: string[];
  overlay: OverlayProps;
}

const PageRenderContext = createContext<PageRenderInput | null>(null);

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

function geometryQuery(page: number) {
  return {
    queryKey: ['mushaf-geometry', page],
    staleTime: Infinity,
    gcTime: 1000 * 60 * 30,
    queryFn: async ({ signal }: { signal: AbortSignal }) => parseGeometry(await api(`/mushaf/geometry/${page}`, { signal })),
  };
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

function pageTitles(chapters: readonly Chapter[]): string[] {
  const ordered = chapters
    .filter((chapter) => Number.isInteger(chapter.firstPage) && chapter.firstPage > 0)
    .slice()
    .sort((a, b) => a.firstPage - b.firstPage);
  let chapterIndex = 0;
  let title = '';
  return Array.from({ length: 604 }, (_, index) => {
    const page = index + 1;
    while (chapterIndex < ordered.length && ordered[chapterIndex]!.firstPage <= page) {
      title = ordered[chapterIndex]!.nameSimple;
      chapterIndex += 1;
    }
    return title;
  });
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
  const [localPage, setPage] = useState(clampMushafPage(initialPage));
  const page = clampMushafPage(requestedPage ?? localPage);
  const userSwipe = useRef(false);
  const lastOffset = useRef(rtlOffsetForPage(initialPage, width));
  const editionStyle = useReaderSettings((s) => s.readerStyle);
  const highlightStyle = useReaderSettings((s) => s.highlightStyle);
  const glowColour = useReaderSettings((s) => s.glowColour);
  const selectedMarks = useUserHighlights((s) => s.words);
  const selectedAyahs = useUserHighlights((s) => s.ayahs);
  const playerChapter = usePlayer((s) => s.chapter);
  const playerVerse = usePlayer((s) => s.verseKey);
  const playerWord = usePlayer((s) => s.word);
  const queryClient = useQueryClient();
  const versesQuery = useQuery<Verse[]>(versesByPageQuery(page));
  const verses = versesQuery.data ?? EMPTY_VERSES;
  const geometryResult = useQuery(geometryQuery(page));
  const bands = geometryResult.data?.lines ?? EMPTY_BANDS;
  const boxes = useMemo(() => proportionalWordBoxes(wordsForPage(verses), bands), [verses, bands]);
  const playerKey = playerVerse ?? '';
  const currentLocation = playerChapter && playerKey && playerWord
    ? `${playerKey}:${playerWord}`
    : null;
  const follow = verseHighlight(j, editionStyle, highlightStyle, glowColour);
  const marks = markStyle(j, editionStyle, glowColour);
  const titleByPage = useMemo(() => pageTitles(chapters), [chapters]);

  const setCurrentPage = useCallback((next: number) => {
    const safe = clampMushafPage(next);
    if (safe === localPage) return;
    setPage(safe);
    pageChanged(safe);
  }, [localPage, pageChanged]);

  useEffect(() => {
    const nearbyPages = pagerWindow(page).filter((candidate) => candidate !== page);
    for (const candidate of nearbyPages) {
      void queryClient.prefetchQuery(versesByPageQuery(candidate));
      void queryClient.prefetchQuery(geometryQuery(candidate));
    }
  }, [page, queryClient]);

  useEffect(() => {
    for (const target of [page, clampMushafPage(page + 1), clampMushafPage(page - 1)]) {
      Image.prefetch?.(`${config.apiBaseUrl}/mushaf/pages/${target}.jpg`).catch(() => undefined);
    }
  }, [page]);

  const autoTurn = shouldAutoTurn(page, playingPage, isPlaying) && playingPage !== null;
  const scrollTarget = requestedPage !== null
    ? clampMushafPage(requestedPage)
    : autoTurn ? clampMushafPage(playingPage!) : page;
  const scrollAnimated = requestedPage !== null || autoTurn;

  // One owner for all programmatic positioning. User swipes update the offset ref at settle time,
  // so the resulting page update does not feed back into another scroll command.
  useEffect(() => {
    if (requestedPage === null && userSwipe.current && !autoTurn) return;
    if (requestedPage !== null) userSwipe.current = false;
    const offset = rtlOffsetForPage(scrollTarget, width);
    if (Math.abs(lastOffset.current - offset) < 0.5) {
      if (requestedPage !== null && scrollTarget === localPage) clearPageJumpRequest();
      return;
    }
    if (!list.current) return;
    list.current.scrollToOffset({ offset, animated: scrollAnimated });
    lastOffset.current = offset;
    if (requestedPage !== null && scrollTarget === localPage) clearPageJumpRequest();
  }, [
    width,
    scrollTarget,
    scrollAnimated,
    requestedPage,
    localPage,
    autoTurn,
    clearPageJumpRequest,
  ]);

  const onScrollBeginDrag = useCallback(() => {
    userSwipe.current = true;
  }, []);

  const onMomentumScrollEnd = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offset = event.nativeEvent.contentOffset.x;
    lastOffset.current = offset;
    userSwipe.current = false;
    setCurrentPage(pageForRtlOffset(offset, width));
    clearPageJumpRequest();
  }, [setCurrentPage, width, clearPageJumpRequest]);

  const overlay: OverlayProps = {
    bands,
    boxes,
    currentLocation,
    selectedMarks,
    selectedAyahs,
    marks,
    follow,
    highlightStyle,
  };
  const renderInput: PageRenderInput = {
    page,
    width,
    height,
    editionStyle,
    toggleChrome,
    chromeHidden,
    titleByPage,
    overlay,
  };
  // This callback is independent of the active page and presentation/query state; FlatList uses
  // extraData to request a pass, while PageView memoization limits the affected rows.
  const renderItem = useCallback(({ item: index }: { item: number }) => {
    return <PageCell index={index} />;
  }, []);

  const getItemLayout = useCallback((_data: ArrayLike<number> | null | undefined, index: number) => ({
    length: width,
    offset: width * index,
    index,
  }), [width]);
  const leadTitle = titleByPage[page - 1] ?? '';

  return (
    <PageRenderContext.Provider value={renderInput}>
      <FlatList
        ref={list}
        testID="madinah-page-pager"
        horizontal
        inverted
        pagingEnabled
        data={PAGE_INDICES}
        initialScrollIndex={page - 1}
        getItemLayout={getItemLayout}
        keyExtractor={(index) => String(pageForRtlIndex(index))}
        renderItem={renderItem}
        onScrollBeginDrag={onScrollBeginDrag}
        onMomentumScrollEnd={onMomentumScrollEnd}
        initialNumToRender={3}
        maxToRenderPerBatch={3}
        windowSize={5}
        showsHorizontalScrollIndicator={false}
        extraData={renderInput}
        accessibilityLabel={`Page ${page}, ${leadTitle}`}
        style={{ flex: 1 }}
      />
    </PageRenderContext.Provider>
  );
}

function PageCell({ index }: { index: number }) {
  const input = useContext(PageRenderContext);
  if (!input) return null;
  const page = pageForRtlIndex(index);
  const current = page === input.page;
  return (
    <PageView
      page={page}
      width={input.width}
      height={input.height}
      editionStyle={input.editionStyle}
      toggleChrome={input.toggleChrome}
      chromeHidden={input.chromeHidden}
      title={input.titleByPage[page - 1] ?? ''}
      overlay={current ? input.overlay : null}
    />
  );
}

interface PageViewProps {
  page: number;
  width: number;
  height: number;
  editionStyle: string;
  toggleChrome: () => void;
  chromeHidden: boolean;
  title: string;
  overlay: OverlayProps | null;
}

const PageView = memo(function PageView({
  page,
  width,
  height,
  editionStyle,
  toggleChrome,
  chromeHidden,
  title,
  overlay,
}: PageViewProps) {
  const [imageSize, setImageSize] = useState<ImageSize | null>(null);
  const [imageFrame, setImageFrame] = useState({ width: 0, height: 0 });
  const [unavailable, setUnavailable] = useState(false);
  const imageRect = imageSize && imageFrame.width && imageFrame.height
    ? fitImageRect(imageFrame.width, imageFrame.height, imageSize.width, imageSize.height)
    : null;
  const imageUri = `${config.apiBaseUrl}/mushaf/pages/${page}.jpg`;

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width: frameWidth, height: frameHeight } = event.nativeEvent.layout;
    setImageFrame((previous) => previous.width === frameWidth && previous.height === frameHeight
      ? previous
      : { width: frameWidth, height: frameHeight });
  }, []);
  const onLoad = useCallback((event: { nativeEvent: { source: ImageSize } }) => {
    const { width: imageWidth, height: imageHeight } = event.nativeEvent.source;
    setImageSize((previous) => previous?.width === imageWidth && previous.height === imageHeight
      ? previous
      : { width: imageWidth, height: imageHeight });
  }, []);
  const onError = useCallback(() => setUnavailable(true), []);
  const bands = overlay?.bands ?? EMPTY_BANDS;
  const boxes = overlay?.boxes ?? EMPTY_BOXES;

  return (
    <View style={[styles.page, { width, height, backgroundColor: editionStyle === 'night' ? '#282723' : '#f7f0df' }]}>
      <View style={styles.imageArea}>
        <CurlFrame
          testID={`mushaf-frame-${page}`}
          onLayout={onLayout}
          style={{ shadowColor: editionStyle === 'night' ? '#000' : '#5e4b2c' }}
        >
          <Image
            testID={`mushaf-scan-${page}`}
            source={{ uri: imageUri }}
            resizeMode="contain"
            style={StyleSheet.absoluteFill}
            onLoad={onLoad}
            onError={onError}
            accessibilityIgnoresInvertColors
          />
          <Pressable
            accessibilityLabel={`Madinah Mushaf page ${page}`}
            onPress={toggleChrome}
            style={StyleSheet.absoluteFill}
          />
          {unavailable && (
            <View pointerEvents="none" style={styles.missingScan}>
              <Text style={[styles.chromeText, { color: editionStyle === 'night' ? '#e8dfcb' : '#66583d' }]}>
                Page scan unavailable
              </Text>
            </View>
          )}
          {editionStyle === 'night' && <View pointerEvents="none" style={styles.nightTint} />}
          {overlay && imageRect && bands.length > 0 && boxes.map((box) => {
            const isCurrent = overlay.currentLocation === box.location;
            const isMarked = overlay.selectedMarks.includes(box.location);
            const ayahMarked = overlay.selectedAyahs.includes(box.verseKey);
            return (
              <Pressable
                key={box.location}
                accessibilityRole="button"
                accessibilityLabel={`Word ${box.location}`}
                onPress={() => router.push(`/reader/word?loc=${encodeURIComponent(box.location)}` as never)}
                onLongPress={() => router.push(`/reader/ayah?key=${encodeURIComponent(box.verseKey)}` as never)}
                style={[
                  styles.wordHit,
                  {
                    left: imageRect.left + box.left * imageRect.width,
                    top: imageRect.top + box.top * imageRect.height,
                    width: box.width * imageRect.width,
                    height: box.height * imageRect.height,
                  },
                  ayahMarked && { backgroundColor: overlay.marks.band.backgroundColor, borderColor: overlay.marks.band.borderColor, borderWidth: 1 },
                  isMarked && { backgroundColor: overlay.marks.word.backgroundColor },
                  isCurrent && {
                    backgroundColor: overlay.follow.word,
                    borderColor: overlay.follow.accent,
                    borderWidth: overlay.highlightStyle === 'glow' ? 1 : 0,
                  },
                ]}
              />
            );
          })}
        </CurlFrame>
      </View>
      {!chromeHidden && <View pointerEvents="none" style={[styles.header, { paddingTop: 4 }]}>
        <Text style={[styles.chromeText, { color: editionStyle === 'night' ? '#e8dfcb' : '#66583d' }]}>Juz’ {juzForPage(page)}</Text>
        <Text style={[styles.chromeText, { color: editionStyle === 'night' ? '#e8dfcb' : '#66583d' }]}>{title}</Text>
      </View>}
      {!chromeHidden && <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Page ${page}. Tap to jump`}
        onPress={() => router.push('/reader/page-jump' as never)}
        style={styles.footer}
      >
        <Text style={[styles.chromeText, { color: editionStyle === 'night' ? '#e8dfcb' : '#66583d' }]}>{page}</Text>
      </Pressable>}
    </View>
  );
});

/** The scan frame. A plain View: no per-page animated worklets while the list scrolls. */
function CurlFrame({
  testID,
  onLayout,
  style,
  children,
}: {
  testID: string;
  onLayout: (event: LayoutChangeEvent) => void;
  style: ViewStyle;
  children: ReactNode;
}) {
  return (
    <View testID={testID} onLayout={onLayout} style={[styles.imageFrame, style]}>
      {children}
    </View>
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
