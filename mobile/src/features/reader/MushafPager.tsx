import { router } from '../../navigation/router';
import { Fragment, forwardRef, memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Animated, FlatList, PixelRatio, Platform, Pressable, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent, I18nManager } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Chapter, Verse } from '../../api/types';
import { prefetchAdjacentPages, useChapters, useVersesByPage, versesByPageQuery } from '../../api/queries';
import { queryClient } from '../../api/queryClient';
import { haptics } from '../../haptics';
import { useA11y } from '../../ui/a11y';
import type { TafsirReadingStyle } from '../../theme/readingStyles';
import { wordGeometry, snapMushafTypeScale } from './geometry';
import { useFollowPause } from './followPause';
import { useFollowedVerseKey, useRecitedVerseKey } from './recitation';
import { useWordPalette, type Highlight } from './wordPaint';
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
  type MushafMarkStyles,
} from './MushafLines';
import { MushafPagePlace, MushafPageScroller, SidewaysAreaProvider, type SidewaysArea } from './MushafPageScroller';
import { MushafWidthCalibrator } from './MushafWidthCalibrator';
import { SurahBanner } from './SurahBanner';
import {
  MUSHAF_CHROME,
  MUSHAF_CHROME_MAX_FONT_SCALE,
  MUSHAF_SIDEWAYS_FONT,
  MUSHAF_FRAME,
  MUSHAF_SIDEWAYS_INK_ROOM,
  isSidewaysPhone,
  mushafChromeHeight,
  mushafPageColumn,
  mushafSidewaysColumn,
  type MushafPageFit,
} from './mushafLayout';
import { useMushafHighlights } from './mushafHighlights';
import { useMushafStyle, type MushafStyle } from './mushafStyles';
import { pageText } from './text/page';
import { prefetchQcfFonts, useHoldForQcfFont, useQcfPageFont } from './qcfFont';
import { mushafFace } from './script';
import { useMushafBasmala } from './useMushafBasmala';
import {
  INDOPAK_16_EDITION,
  MADANI_EDITION,
  convertPage,
  mushafEdition,
  pageForLocation,
  pageForVerseKey,
  type MushafEdition,
  type MushafEditionId,
} from './mushafEditions';
import { useReaderSettings, type HighlightStyle, type Script } from './readerSettings';
import { useBookmarks } from '../../state/bookmarks';
import { ayahBand, type AyahPress } from './freeroam/ayahBand';
import { quranLtr } from '../../ui/quranDirection';
import { useContentDimensions } from '../../ui/primitives/contentWidth';

interface MushafPagerProps {
  chapter: number;
  meta: Chapter | undefined;
  /** The opened chapter's verses, for following the recitation and initialVerse resolution. */
  verses: readonly Verse[];
  initialVerse?: number;
  /** Printed page to open at; takes precedence over the verse's own page. */
  initialPage?: number;
  /** The printed Mushaf `initialPage` is numbered in; absent means the Madani print. */
  initialPrint?: MushafEditionId;
  /** Called with the printed page the reader turns to. */
  onPageChange?: (page: number) => void;
  /** The Learner started swiping the pages by hand (not a turn made by the recitation). */
  onSwipeStart?: () => void;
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
  /** Space below the page (safe-area bottom; on a phone held sideways, the dock's room too). */
  bottom: number;
  /** The header and dock are put away. Only a phone held sideways uses it: its page then runs between the safe edges. */
  chromeHidden?: boolean;
  /** The settled safe edges of the glass. */
  safeTop?: number;
  safeBottom?: number;
}

/** Opens a printed page in the book. */
export interface MushafPagerHandle {
  goToPage: (page: number) => void;
}

/** The Madinah Mushaf has 604 printed pages; page numbers are fixed, not computed. */
export const MUSHAF_PAGE_COUNT = MADANI_EDITION.pageCount;
const pageNumbersFor = (edition: MushafEdition) => Array.from({ length: edition.pageCount }, (_, index) => index + 1);
/** Two-up spreads: each item is a spread number holding pages 2n-1 and 2n. */
const spreadsFor = (edition: MushafEdition) => Array.from({ length: Math.ceil(edition.pageCount / 2) }, (_, index) => index + 1);
const PAGES_BY_EDITION = new Map<MushafEditionId, { pages: number[]; spreads: number[] }>(
  [MADANI_EDITION, INDOPAK_16_EDITION].map((edition) => [edition.id, { pages: pageNumbersFor(edition), spreads: spreadsFor(edition) }]),
);
export const PAGE_NUMBERS = PAGES_BY_EDITION.get('madani')!.pages;
/** A tablet or desktop window shows the book open at two pages; phones in landscape stay single-page. */
export const TWO_UP_MIN_WIDTH = 700;

export { MUSHAF_FRAME };
export const TWO_UP_MIN_HEIGHT = 520;
/** How long a page that had to wait for its font takes to ink in. */
const PAGE_INK_IN_MS = 220;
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
    initialPrint,
    onPageChange,
    onSwipeStart,
    script,
    fontScale,
    tajweed,
    showBismillah,
    translationId = 20,
    top,
    bottom,
    chromeHidden = false,
    safeTop = 0,
    safeBottom = 0,
    ...rest
  } = props;
  const { width, height } = useContentDimensions();
  const insets = useSafeAreaInsets();
  const chapters = useChapters()?.data;
  // Each script is read from its own printed Mushaf: IndoPak has its own 16-line, 548-page print.
  // Page numbers inside the pager (and reported by onPageChange) are that print's; links and
  // bookmarks outside the reader always carry Madani page numbers.
  const edition = mushafEdition(script);
  const { pages: pageNumbers, spreads } = PAGES_BY_EDITION.get(edition.id)!;
  const pageCount = edition.pageCount;
  const pageOfVerse = useMemo(
    () => new Map(verses.map((verse) => [
      verse.verseKey,
      edition.id === 'madani' ? verse.pageNumber : pageForVerseKey(edition, verse.verseKey),
    ])),
    [edition, verses],
  );
  const initialPage = useMemo(() => {
    if (requestedPage && requestedPage >= 1) {
      const from = initialPrint === 'indopak16' ? INDOPAK_16_EDITION : MADANI_EDITION;
      return convertPage(from, edition, requestedPage);
    }
    // The page tables are bundled, so the opening page never waits on the surah's verses; when
    // they are already here they agree with the tables.
    if (initialVerse) {
      const match = verses.find((verse) => verse.verseNumber === initialVerse);
      return (match && pageOfVerse.get(match.verseKey)) || pageForLocation(edition, chapter, initialVerse);
    }
    if (edition.id === 'madani' && meta?.firstPage) return meta.firstPage;
    return edition.chapterStartPages[chapter - 1] ?? 1;
  }, [chapter, edition, initialPrint, initialVerse, meta?.firstPage, pageOfVerse, requestedPage, verses]);
  const isLandscape = width > height;
  const twoUp = isLandscape && width >= TWO_UP_MIN_WIDTH && height >= TWO_UP_MIN_HEIGHT;
  const isCompactLandscape = isSidewaysPhone(width, height);
  const pageWidth = twoUp ? Math.floor(width / 2) : width;
  // On phones rotated to landscape, keep single-page text clear of the camera notch / Dynamic Island.
  const horizontalInset = twoUp ? 0 : Math.max(insets.left, insets.right);
  const spreadIndex = useCallback(
    (page: number) => Math.max(0, Math.min((twoUp ? spreads.length : pageCount) - 1, twoUp ? Math.floor((page - 1) / 2) : page - 1)),
    [pageCount, spreads.length, twoUp],
  );
  const currentPageRef = useRef(initialPage);
  // Switching to or from IndoPak keeps the reader on the same words: the open page is mapped to the
  // page of the new print that starts with the same word. Done during render so the remounted list
  // opens at the mapped page.
  const editionRef = useRef(edition);
  if (editionRef.current.id !== edition.id) {
    currentPageRef.current = convertPage(editionRef.current, edition, currentPageRef.current);
    editionRef.current = edition;
  }
  const initialIndex = spreadIndex(currentPageRef.current);
  const indexRef = useRef(initialIndex);
  const listRef = useRef<FlatList<number>>(null);
  const prevGeometryRef = useRef({ width, twoUp });

  const warmNeighbours = useCallback(
    (page: number) => {
      if (typeof prefetchAdjacentPages === 'function') prefetchAdjacentPages(page, translationId, edition);
      if (script === 'uthmani' && !tajweed) prefetchQcfFonts(page);
    },
    [edition, script, tajweed, translationId],
  );

  const jumpToPage = useCallback(
    (page: number) => {
      const clampedPage = Math.max(1, Math.min(pageCount, page));
      const target = spreadIndex(clampedPage);
      currentPageRef.current = clampedPage;
      indexRef.current = target;
      onPageChange?.(clampedPage);
      warmNeighbours(clampedPage);
      listRef.current?.scrollToIndex({ index: target, animated: true });
    },
    [onPageChange, pageCount, spreadIndex, warmNeighbours],
  );
  useImperativeHandle(ref, () => ({ goToPage: jumpToPage }), [jumpToPage]);

  // Keep the open printed page anchored when the device rotates or resizes (iPad Split View / Stage Manager).
  useEffect(() => {
    const prev = prevGeometryRef.current;
    if (prev.width === width && prev.twoUp === twoUp) return;
    prevGeometryRef.current = { width, twoUp };
    const target = spreadIndex(currentPageRef.current);
    indexRef.current = target;
    const place = () => listRef.current?.scrollToOffset({ offset: target * width, animated: false });
    place();
    if (Platform.OS !== 'web') return;
    // A browser snaps again once the resized pages are laid out, and lands on the first page: put it back.
    const timers = [50, 250, 600].map((ms) => setTimeout(() => {
      if (indexRef.current === target) place();
    }, ms));
    return () => timers.forEach(clearTimeout);
  }, [spreadIndex, twoUp, width]);

  const registeredPages = useRef(new Map<string, number>());
  const onRegisterVerses = useCallback((pageNum: number, loaded: readonly Verse[]) => {
    for (const v of loaded) {
      registeredPages.current.set(v.verseKey, pageNum);
    }
  }, []);

  // Report the page we opened at and immediately prefetch adjacent pages & QCF V2 fonts. After a
  // switch to or from IndoPak, report the mapped page instead of jumping back to the opening page.
  const reportedEditionRef = useRef(edition.id);
  const openedAtRef = useRef(initialPage);
  useEffect(() => {
    if (reportedEditionRef.current !== edition.id) {
      reportedEditionRef.current = edition.id;
      openedAtRef.current = initialPage;
      registeredPages.current.clear();
    } else if (openedAtRef.current !== initialPage) {
      // The place the reader was asked to open at changed after the list mounted (a carried ayah,
      // late data). While the reader is still on the old opening page, move the list there too, or
      // the header and the page shown disagree; once they have turned pages, keep their page.
      const untouched = currentPageRef.current === openedAtRef.current;
      openedAtRef.current = initialPage;
      if (untouched) {
        currentPageRef.current = initialPage;
        const target = spreadIndex(initialPage);
        if (target !== indexRef.current) listRef.current?.scrollToIndex({ index: target, animated: false });
      }
    }
    // A rotation (spreadIndex changes) keeps the page being read; it is not a new opening place.
    indexRef.current = spreadIndex(currentPageRef.current);
    onPageChange?.(currentPageRef.current);
    warmNeighbours(currentPageRef.current);
  }, [edition.id, initialPage, onPageChange, spreadIndex, warmNeighbours]);

  const playingVerse = useFollowedVerseKey();

  const maxLines = edition.gridLines;

  // Full-bleed page height minus only the slim page chrome and footer bar (compact in phone landscape).
  const chromeAllowance = mushafChromeHeight(isCompactLandscape);
  const blockHeight = useMemo(
    () => Math.max(0, height - top - bottom - chromeAllowance),
    [bottom, chromeAllowance, height, top],
  );

  const pageFontScale = useMemo(() => {
    const geometry = wordGeometry(1, PixelRatio.getFontScale(), script, false);
    const face = mushafFace(script);
    const lineHeight = geometry.arabicFont * face.lineRatio;
    // Sideways the page scrolls, so its height does not size the text.
    const verticalFit = isCompactLandscape ? 1 : Math.min(1, blockHeight / Math.max(1, maxLines * lineHeight));
    return snapMushafTypeScale(fontScale * Math.max(verticalFit, 0.55));
  }, [blockHeight, fontScale, isCompactLandscape, maxLines, script]);

  // Turn to the page the recitation reaches, unless the reader is already there or just turned
  // a page by hand: the next ayah after the pause brings the book back.
  const pause = useFollowPause();
  // A recitation of another surah that was already going when this one was opened must not turn the
  // book away from the surah the reader picked: follow it only once it reaches this surah, or once
  // its ayah has been on the page shown.
  const followArmed = useRef(false);
  useEffect(() => {
    if (!playingVerse) return;
    if (playingVerse.startsWith(`${chapter}:`)) followArmed.current = true;
    if (pause.paused()) return;
    let page = pageOfVerse.get(playingVerse) ?? registeredPages.current.get(playingVerse);
    if (!page) {
      const current = twoUp ? indexRef.current * 2 + 1 : indexRef.current + 1;
      const candidates = [current, current + 1, current + 2, current - 1];
      for (const p of candidates) {
        if (p < 1 || p > pageCount) continue;
        const cached = queryClient.getQueryData<Verse[]>(versesByPageQuery(p, translationId, edition).queryKey);
        if (cached?.some((v) => v.verseKey === playingVerse)) {
          page = p;
          break;
        }
      }
    }
    if (!page) return;
    const target = spreadIndex(page);
    if (target === indexRef.current) {
      followArmed.current = true;
      // On an open spread the recitation may be on either page: that one is kept when a tablet is turned upright.
      currentPageRef.current = page;
      return;
    }
    if (!followArmed.current) return;
    // Remembered here, not when the scroll settles: a scroll made by the app need not report its end,
    // and a rotation goes back to the page remembered.
    currentPageRef.current = page;
    indexRef.current = target;
    onPageChange?.(page);
    warmNeighbours(page);
    listRef.current?.scrollToIndex({ index: target, animated: true });
    void haptics.tick();
  }, [chapter, edition, onPageChange, pageCount, pageOfVerse, playingVerse, spreadIndex, translationId, twoUp, warmNeighbours, pause]);

  const onMomentumScrollEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      // In a right-to-left interface the event's x is measured from the content's left edge, where
      // the last page sits; count from the first page as the list itself does.
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      const x = I18nManager.isRTL && contentSize && layoutMeasurement
        ? contentSize.width - layoutMeasurement.width - contentOffset.x
        : contentOffset.x;
      const next = Math.round(x / width);
      const clamped = Math.max(0, Math.min(spreadIndex(pageCount), next));
      if (clamped !== indexRef.current) {
        void haptics.tick();
      }
      indexRef.current = clamped;
      const settledPage = twoUp ? clamped * 2 + 1 : clamped + 1;
      currentPageRef.current = settledPage;
      onPageChange?.(settledPage);
      warmNeighbours(settledPage);
    },
    [onPageChange, pageCount, spreadIndex, twoUp, warmNeighbours, width],
  );

  // As soon as a swipe starts, warm two pages either way, so a quick second swipe lands on a page
  // that is already fetched and has its font, instead of waiting for the first swipe to settle.
  const onScrollBeginDrag = useCallback(() => {
    pause.note();
    onSwipeStart?.();
    const current = currentPageRef.current;
    warmNeighbours(Math.max(1, current - 1));
    warmNeighbours(Math.min(pageCount, current + 1));
  }, [pageCount, pause, warmNeighbours, onSwipeStart]);

  // The ayah the reader was opened at, kept when the screen drops it later on.
  const openingKey = initialVerse ? `${chapter}:${initialVerse}` : requestedPage ? null : `${chapter}:1`;
  const [opening, setOpening] = useState({ chapter, verseKey: openingKey });
  if (opening.chapter !== chapter || (initialVerse && opening.verseKey !== openingKey)) setOpening({ chapter, verseKey: openingKey });
  const area = useMemo<SidewaysArea | null>(
    () => (isCompactLandscape
      ? { height, headerRoom: top, dockRoom: bottom, safeTop, safeBottom, chromeHidden, opening: opening.verseKey, pause }
      : null),
    [bottom, chromeHidden, height, isCompactLandscape, opening.verseKey, pause, safeBottom, safeTop, top],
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
      const next = Math.max(0, Math.min(spreadIndex(pageCount), indexRef.current + delta));
      if (next === indexRef.current) return;
      jumpToPage(twoUp ? next * 2 + 1 : next + 1);
    };
    win.addEventListener('keydown', onKey);
    return () => win.removeEventListener?.('keydown', onKey);
  }, [jumpToPage, pageCount, spreadIndex, twoUp]);

  return (
    <View style={styles.pagerRoot}>
      <MushafWidthCalibrator family={mushafFace(script).family} />
      <SidewaysAreaProvider value={area}>
      <FlatList
        key={`${edition.id}-${twoUp ? 'two-up' : 'one-up'}`}
        ref={listRef}
        testID="mushaf-pager"
        style={styles.pager}
        horizontal
        pagingEnabled
        decelerationRate="fast"
        data={twoUp ? spreads : pageNumbers}
        keyExtractor={(item) => String(item)}
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        initialScrollIndex={initialIndex > 0 ? initialIndex : undefined}
        initialNumToRender={1}
        maxToRenderPerBatch={2}
        // Two pages mounted either side, so two quick swipes still land on a drawn page.
        windowSize={5}
        removeClippedSubviews={Platform.OS === 'android'}
        onScrollBeginDrag={onScrollBeginDrag}
        onMomentumScrollEnd={onMomentumScrollEnd}
        showsHorizontalScrollIndicator={false}
        renderItem={renderItem}
      />
      </SidewaysAreaProvider>
    </View>
  );
});

interface PageSlotProps extends Omit<PageViewProps, 'page' | 'isLoading' | 'failed' | 'onRetry'> {
  pageNumber: number;
  translationId: number;
  onRegisterVerses?: (pageNumber: number, verses: readonly Verse[]) => void;
}

/**
 * One printed page, fetched by its number. The page's verses come from the page endpoint, so a
 * page that ends one surah and opens the next is rendered whole.
 */
export const MushafPageSlot = memo(function MushafPageSlot({ pageNumber, translationId, script, onRegisterVerses, ...rest }: PageSlotProps) {
  const query = useVersesByPage(pageNumber, translationId, mushafEdition(script));
  useEffect(() => {
    if (query.data && query.data.length > 0) {
      onRegisterVerses?.(pageNumber, query.data);
    }
  }, [onRegisterVerses, pageNumber, query.data]);
  const page = useMemo(() => {
    const grouped = groupMushafPages(query.data ?? [], script);
    return grouped.find((entry) => entry.pageNumber === pageNumber) ?? emptyPage(pageNumber);
  }, [query.data, pageNumber, script]);
  return (
    <MushafPageView
      page={page}
      isLoading={Boolean(query.isLoading && page.lines.length === 0)}
      failed={Boolean(query.isError && page.lines.length === 0)}
      onRetry={query.refetch}
      script={script}
      {...rest}
    />
  );
});

interface PageViewProps {
  page: MushafPage;
  isLoading?: boolean;
  /** The page could not be fetched and nothing is saved for it: the frame shows why and what to do. */
  failed?: boolean;
  onRetry?: () => void;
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
  /** A phone held sideways: compact chrome, the text sized by the width, and the page scrolls. */
  compact?: boolean;
  /** Whether two pages are open side-by-side on a tablet/desktop spread. */
  twoUp?: boolean;
}

export const MushafPageView = memo(function MushafPageView({
  page,
  isLoading = false,
  failed = false,
  onRetry,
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
}: PageViewProps) {
  const style = useMushafStyle(useReaderSettings((s) => s.mushafStyle));
  const words = useMushafHighlights((state) => state.words);
  const ayahs = useMushafHighlights((state) => state.ayahs);
  const toggleAyah = useMushafHighlights((state) => state.toggleAyah);

  // Request the KFGQPC QCF V2 page font when in Uthmani plain mode; falls back smoothly while loading.
  const qcfFamily = useQcfPageFont(page.pageNumber, script === 'uthmani' && !tajweed);
  const holdForFont = useHoldForQcfFont(page.pageNumber, script === 'uthmani' && !tajweed);
  const waiting = isLoading || holdForFont;
  // A page that had to wait inks in instead of snapping on; one that was ready just appears.
  const { reduceMotion } = useA11y();
  const ink = useRef(new Animated.Value(1)).current;
  const waited = useRef(false);
  useEffect(() => {
    if (waiting) {
      waited.current = true;
      return;
    }
    if (!waited.current) return;
    waited.current = false;
    if (reduceMotion) return;
    ink.setValue(0);
    Animated.timing(ink, { toValue: 1, duration: PAGE_INK_IN_MS, useNativeDriver: true }).start();
  }, [waiting, reduceMotion, ink]);

  // Precompute per-page highlight palette and mark tints ONCE instead of 15x in each MushafLine.
  const { hl, markStyles } = useWordPalette('page', readerStyle, highlightStyle);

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
  const face = mushafFace(script);
  // One centred text column for every page of this screen: wide screens get a book-width column
  // instead of lines stretched across the glass, and the reader's Text Size narrows it, never loosens it.
  const { gridLines } = mushafEdition(script);
  const { containerWidth, horizontalPad } = compact
    ? mushafSidewaysColumn({ pageWidth: width, horizontalInset, script, userScale: userFontScale })
    : mushafPageColumn({
      pageWidth: width,
      horizontalInset,
      blockHeight,
      lineRatio: face.lineRatio,
      script,
      userScale: userFontScale,
      gridLines,
    });
  // Until the words are here the frame stands at about a full page's height.
  const emptyHeight = compact ? Math.round(gridLines * face.lineRatio * Math.min(MUSHAF_SIDEWAYS_FONT, containerWidth / 16)) : undefined;
  const headers = useMemo(() => page.lines.filter((line) => lineStartsSurah(line)).length, [page.lines]);
  // The frame's two lines stand inside the page's existing side margin: what they take comes off
  // the margin, never off the text column, so the fifteen lines keep the width they were fitted to.
  const frame = compact ? MUSHAF_FRAME.compact : MUSHAF_FRAME.normal;
  const framePad = Math.min(Math.max(0, horizontalPad - frame.side), twoUp ? 6 : 12);
  const frameMargin = horizontalPad - frame.side - framePad;
  const surahName = byChapter.get(page.chapterIds[0] ?? chapter)?.nameSimple;
  const isOddPage = page.pageNumber % 2 === 1;
  // Saved pages carry Madani page numbers, so another print matches by ayah only.
  const isMadaniPrint = mushafEdition(script).id === 'madani';
  const isBookmarked = useBookmarks((s) =>
    s.items.some((item) => (isMadaniPrint && item.pageNumber === page.pageNumber) || page.verseKeys.includes(item.verseKey)),
  );

  const pageBody = (
    <View
      testID={`mushaf-page-${page.pageNumber}`}
        style={[
          styles.page,
          {
            width,
            backgroundColor: style.page,
            ...(twoUp && isOddPage ? { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: `${style.rule}55` } : {}),
          },
        ]}
      >
      <MushafPageScroller
        testID={`mushaf-page-scroll-${page.pageNumber}`}
        contentStyle={{ paddingTop: top, paddingBottom: bottom, paddingHorizontal: horizontalInset }}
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
      {/* The running head: the surahs on this page. Juz and Hizb moved to the footer. */}
      <View style={[styles.runningHead, compact && styles.runningHeadCompact]}>
        <Text
          testID="mushaf-page-surah"
          accessibilityLanguage="ar"
          numberOfLines={1}
          maxFontSizeMultiplier={MUSHAF_CHROME_MAX_FONT_SCALE}
          style={[styles.chromeSurah, compact && styles.chromeSurahCompact, { color: style.muted }]}
        >
          {surahNames}
        </Text>
      </View>
      <View
        testID={`mushaf-page-frame-${page.pageNumber}`}
        style={[styles.frame, compact && styles.frameCompact, compact && styles.hug, { borderColor: style.rule, marginHorizontal: frameMargin }]}
      >
      <View style={[styles.frameInner, compact && styles.frameInnerCompact, compact && styles.hug, compact && !failed && waiting && { height: emptyHeight }, { borderColor: style.bannerGold ?? style.rule }]}>
      {failed ? (
        <MushafPageError pageNumber={page.pageNumber} style={style} compact={compact} scrolls={compact} onRetry={onRetry} />
      ) : waiting ? (
        <MushafPageSkeleton tint={style.muted} />
      ) : (
        <Animated.View testID="mushaf-page-ink" style={[styles.inkIn, compact && styles.hug, { opacity: ink }]}>
        <MushafPageLayoutProvider
          fontScale={fontScale}
          script={script}
          tajweed={tajweed}
          face={face}
          qcfFamily={qcfFamily}
          items={page.lines}
          // Sideways there is no block to fill: the lines keep their own height and the page scrolls.
          blockHeight={compact ? undefined : blockHeight}
          headers={headers}
          containerWidth={containerWidth}
          maxFontSize={compact ? MUSHAF_SIDEWAYS_FONT : undefined}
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
            horizontalPad={framePad}
            script={script}
            tajweed={tajweed}
            readerStyle={readerStyle}
            highlightStyle={highlightStyle}
            fadeMs={fadeMs}
            startingVerseKey={startingVerseKey}
            words={words}
            ayahs={ayahs}
            toggleAyah={toggleAyah}
            scrolls={compact}
          />
        </MushafPageLayoutProvider>
        </Animated.View>
      )}
      </View>
      </View>
      {/* Reserved strip in normal flow — never floats over the text, so the page number can
          never sit on top of the last line, however many surah panels the page carries. */}
      <View style={[styles.bottomBar, compact && styles.bottomBarCompact, { paddingHorizontal: Math.max(0, frameMargin) + 6 }]}>
        <MushafPageFooter
          pageNumber={page.pageNumber}
          juz={page.juzNumber}
          hizb={page.hizbNumber}
          trailing={twoUp ? surahName ?? '' : undefined}
          compact={compact}
        />
      </View>
      </MushafPageScroller>
      {/* Tactile open-book inner spine shadow along the binding edge */}
      <View
        pointerEvents="none"
        style={[
          styles.spine,
          isOddPage ? styles.spineLeft : styles.spineRight,
          { backgroundColor: style.spine },
        ]}
      />
    </View>
  );

  return pageBody;
});

/**
 * Shown inside the frame when a page could not be fetched and no copy of it is on the phone.
 * Both ways out are here: try again, or keep the whole Mushaf offline.
 */
export const MushafPageError = memo(function MushafPageError({
  pageNumber,
  style,
  compact,
  scrolls = false,
  onRetry,
}: {
  pageNumber: number;
  style: MushafStyle;
  compact: boolean;
  /** The page scrolls: the card takes its own height instead of filling the frame. */
  scrolls?: boolean;
  onRetry?: () => void;
}) {
  return (
    <View testID={`mushaf-page-error-${pageNumber}`} accessibilityRole="alert" style={[styles.errorWrap, scrolls && styles.errorWrapScroll]}>
      <Text accessibilityLanguage="en" style={[styles.errorTitle, { color: style.ink }]}>
        {pageText.errorTitle(pageNumber)}
      </Text>
      {!compact && (
        <Text accessibilityLanguage="en" style={[styles.errorBody, { color: style.muted }]}>
          {pageText.errorBody}
        </Text>
      )}
      <Pressable
        testID={`mushaf-page-retry-${pageNumber}`}
        accessibilityRole="button"
        onPress={() => onRetry?.()}
        style={[styles.errorAction, { backgroundColor: style.play }]}
      >
        <Text accessibilityLanguage="en" style={[styles.errorActionText, { color: style.playInk }]}>
          {pageText.tryAgain}
        </Text>
      </Pressable>
      <Pressable
        testID={`mushaf-page-download-${pageNumber}`}
        accessibilityRole="button"
        onPress={() => router.push('/offline-mushaf')}
        style={[styles.errorAction, { borderWidth: StyleSheet.hairlineWidth, borderColor: style.muted }]}
      >
        <Text accessibilityLanguage="en" style={[styles.errorActionText, { color: style.ink }]}>
          {pageText.downloadMushaf}
        </Text>
      </Pressable>
    </View>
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
export const MushafPageLines = memo(function MushafPageLines({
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
  onAyahPress,
  scrolls = false,
}: {
  page: MushafPage;
  chapter: number;
  byChapter: Map<number, Chapter>;
  style: MushafStyle;
  hl: Highlight;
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
  /** Freeroam: a tap on any word selects its ayah instead of opening the word sheet. */
  onAyahPress?: AyahPress;
  /** The page scrolls instead of filling a fixed block: the lines take their own height. */
  scrolls?: boolean;
}) {
  const fit = useMushafLayout()?.pageFit(page.pageNumber) ?? null;
  // One stable handler per line, each adding the band of the tapped ayah's lines (when the fit is known).
  const pitch = fit ? fit.lineBox + (fit.leading ?? 0) : null;
  const lineHandlers = useMemo(() => {
    if (!onAyahPress) return null;
    const keys = page.lines.map((line) => line.verseKeys);
    return page.lines.map((_, i) => (verseKey: string, pageY?: number) =>
      onAyahPress(verseKey, pageY, pageY === undefined || pitch === null ? undefined : ayahBand(keys, i, verseKey, pitch, pageY)),
    );
  }, [onAyahPress, page.lines, pitch]);
  // The Mushaf follows the recitation ayah by ayah (word by word is the Word by word layout's).
  // Only the lines holding the recited ayah get it, so the others skip re-rendering as it moves.
  const recitedVerse = useRecitedVerseKey();

  return (
    <View testID={`mushaf-page-lines-${page.pageNumber}`} style={[styles.lines, scrolls && styles.linesScroll, { gap: fit?.leading ?? 0, paddingHorizontal: horizontalPad }]}>
      {page.lines.map((line, lineIndex) => {
        const startsSurah = lineStartsSurah(line);
        const surahId = startingSurahIdOf(line, chapter);
        const surahMeta = byChapter.get(surahId);
        const lineBandKey = recitedVerse && line.verseKeys.includes(recitedVerse) ? recitedVerse : startingVerseKey;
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
              startingVerseKey={lineBandKey}
              marks={words}
              ayahMarks={ayahs}
              onMarkerPress={toggleAyah}
              onAyahPress={lineHandlers?.[lineIndex]}
              medallionColor={style.medallion}
              mushafStyle={style}
              hl={hl}
              markStyles={markStyles}
            />
          </Fragment>
        );
      })}
      {scrolls && <MushafPagePlace lines={page.lines} fit={fit} />}
    </View>
  );
});

/** The print writes the surah heading with the word "سورة", matching the reference Mushaf. */
const SURAH_BANNER_PREFIX = 'سُورَةُ ';

export { BASMALA_QCF_GLYPHS, BASMALA_QCF_PAGE } from './basmala';

/**
 * A surah's panel on the printed page. It takes exactly the share of the grid the fit reserved
 * for it, so the banner and the basmala can never push the page's lines past the page foot.
 */
export const MushafSurahPanel = memo(function MushafSurahPanel({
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
  style: MushafStyle;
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
  const basmala = useMushafBasmala(script, family, showBismillah);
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
        chapterId={chapterId}
        onPress={() => {
          void haptics.select();
          router.push('/reader/map');
        }}
      />
      {showBismillah && (
        <Text
          testID="mushaf-basmala"
          accessibilityLanguage="ar"
          accessible={basmala.label !== ''}
          accessibilityLabel={basmala.label}
          allowFontScaling={false}
          numberOfLines={1}
          style={{
            fontFamily: basmala.fontFamily,
            fontSize: basmalaFontSize,
            lineHeight: basmalaLineHeight,
            textAlign: 'center',
            writingDirection: 'rtl',
            color: style.ink,
            includeFontPadding: false,
          }}
        >
          {basmala.text}
        </Text>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  pagerRoot: { flex: 1, overflow: 'hidden' },
  pager: { flex: 1 },
  // A printed page keeps its sides in every interface language: spine, ribbon, header and the two-up order.
  spread: { ...quranLtr, height: '100%', flexDirection: 'row-reverse' },
  page: { ...quranLtr, height: '100%', overflow: 'hidden' },
  spine: { position: 'absolute', top: 0, bottom: 0, width: 5, zIndex: 1 },
  spineLeft: { left: 0 },
  spineRight: { right: 0 },
  bookmarkRibbon: {
    position: 'absolute',
    zIndex: 4,
    alignItems: 'center',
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
  chromeSurahCompact: { lineHeight: 17 },
  chromeSurah: {
    flex: 1,
    minWidth: 0,
    textAlign: 'center',
    writingDirection: 'rtl',
    fontSize: 13.5,
    lineHeight: 20,
    fontFamily: 'NotoKufiArabic-SemiBold',
  },
  lines: { flex: 1, paddingHorizontal: 18, justifyContent: 'center', overflow: 'hidden' },
  // Sideways nothing is cut: the marks of the first and last line may stand past their boxes.
  hug: { flex: 0, flexGrow: 0, flexShrink: 0, flexBasis: 'auto', overflow: 'visible' },
  linesScroll: {
    flex: 0, flexGrow: 0, flexShrink: 0, flexBasis: 'auto', overflow: 'visible', paddingVertical: MUSHAF_SIDEWAYS_INK_ROOM,
  },
  bottomBar: { height: MUSHAF_CHROME.normal.footer, justifyContent: 'center', overflow: 'hidden' },
  bottomBarCompact: { height: MUSHAF_CHROME.compact.footer },
  inkIn: { flex: 1 },
  runningHead: {
    height: MUSHAF_CHROME.normal.header + MUSHAF_CHROME.normal.headerGap - MUSHAF_FRAME.normal.vertical,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
  },
  runningHeadCompact: {
    height: MUSHAF_CHROME.compact.header + MUSHAF_CHROME.compact.headerGap - MUSHAF_FRAME.compact.vertical,
  },
  // Board: a 2px accent line, then a 1px gold line inside it.
  frame: { ...quranLtr, flex: 1, borderWidth: 2, borderRadius: 10, padding: 2 },
  frameCompact: { padding: 1 },
  frameInner: { flex: 1, borderWidth: 1, borderRadius: 7, paddingTop: 4, paddingBottom: 2, overflow: 'hidden' },
  frameInnerCompact: { paddingTop: 0, paddingBottom: 0 },
  errorWrap: { direction: 'ltr', flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 20 },
  errorWrapScroll: { flex: 0, flexGrow: 0, flexShrink: 0, flexBasis: 'auto', paddingVertical: 16 },
  errorTitle: { fontFamily: 'Inter-SemiBold', fontWeight: '700', fontSize: 17, lineHeight: 22, textAlign: 'center' },
  errorBody: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  errorAction: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  errorActionText: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  skeletonWrap: { flex: 1, paddingHorizontal: 22, justifyContent: 'space-evenly', alignItems: 'center' },
  skeletonBar: { height: 14, borderRadius: 7, opacity: 0.14 },
});
