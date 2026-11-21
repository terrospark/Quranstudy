import { Fragment, forwardRef, memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { router } from 'expo-router';
import {
  FlatList,
  PixelRatio,
  Platform,
  StyleSheet,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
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
import { flags } from '../../config/flags';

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
const PAGE_NUMBERS = Array.from({ length: MUSHAF_PAGE_COUNT }, (_, index) => index + 1);
/** Two-up spreads: spread 0 holds page 1; spread k (k >= 1) holds page 2k (right) and 2k+1 (left). */
const SPREADS = Array.from({ length: Math.floor(MUSHAF_PAGE_COUNT / 2) + 1 }, (_, index) => index);
/** A tablet or desktop window shows the book open at two pages. */
const TWO_UP_MIN_WIDTH = 700;
const SKELETON_ROWS = Array.from({ length: 13 }, (_, i) => i);

function emptyPage(pageNumber: number): MushafPage {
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
  const twoUp = flags.twoPageSpread && width >= TWO_UP_MIN_WIDTH;
  const pageWidth = twoUp ? Math.floor(width / 2) : width;
  const spreadIndex = useCallback(
    (page: number) => {
      if (!twoUp) return Math.max(0, Math.min(MUSHAF_PAGE_COUNT - 1, page - 1));
      if (page <= 1) return 0;
      return Math.min(SPREADS.length - 1, Math.floor(page / 2));
    },
    [twoUp],
  );
  const initialIndex = spreadIndex(initialPage);
  const indexRef = useRef(initialIndex);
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
      const target = spreadIndex(page);
      indexRef.current = target;
      onPageChange?.(page);
      warmNeighbours(page);
      listRef.current?.scrollToIndex({ index: target, animated: true });
    },
    [onPageChange, spreadIndex, warmNeighbours],
  );
  useImperativeHandle(ref, () => ({ goToPage: jumpToPage }), [jumpToPage]);

  // Report the page we opened at and immediately prefetch adjacent pages & QCF V2 fonts.
  useEffect(() => {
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

  const maxLines = MUSHAF_GRID_LINES;

  // Full-bleed page height minus only the slim page chrome (28pt) and footer bar (36pt) + 8pt cushion.
  const blockHeight = useMemo(
    () => Math.max(0, height - top - bottom - 72),
    [bottom, height, top],
  );

  const pageFontScale = useMemo(() => {
    const geometry = wordGeometry(fontScale, PixelRatio.getFontScale(), script, false);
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
      const settledPage = twoUp ? (clamped === 0 ? 1 : clamped * 2) : clamped + 1;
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
          readerStyle={readerStyle}
          highlightStyle={highlightStyle}
          fadeMs={fadeMs}
          startingVerseKey={startingVerseKey}
        />
      );
      return twoUp ? (
        // Facing pages: even on the right, odd on the left (as in printed Madinah Mushaf).
        <View style={[styles.spread, { width }]}>
          {item === 0 ? (
            <>
              {slot(1)}
              <View style={{ width: pageWidth }} />
            </>
          ) : (
            <>
              {slot(item * 2)}
              {item * 2 + 1 <= MUSHAF_PAGE_COUNT ? slot(item * 2 + 1) : <View style={{ width: pageWidth }} />}
            </>
          )}
        </View>
      ) : slot(item);
    },
    [blockHeight, bottom, chapter, chapters, fadeMs, highlightStyle, meta, onRegisterVerses, pageFontScale,
      pageWidth, readerStyle, script, showBismillah, startingVerseKey, tajweed, top,
      translationId, twoUp, width],
  );

  // Keyboard navigation on iPad / desktop / web.
  useEffect(() => {
    const win = globalThis as unknown as {
      addEventListener?: (type: string, listener: (event: any) => void) => void;
      removeEventListener?: (type: string, listener: (event: any) => void) => void;
    };
    if (!win.addEventListener) return;
    const onKey = (event: { key?: string; code?: string; metaKey?: boolean; ctrlKey?: boolean; preventDefault?: () => void; target?: { tagName?: string } }) => {
      if (event.target?.tagName && /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
      if (event.key === ' ' || event.code === 'Space') {
        event.preventDefault?.();
        void usePlayer.getState().toggle();
        return;
      }
      if ((event.metaKey || event.ctrlKey) && (event.key === 'f' || event.key === 'F')) {
        event.preventDefault?.();
        router.navigate('/search' as never);
        return;
      }
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      const delta = event.key === 'ArrowLeft' ? 1 : -1;
      const next = Math.max(0, Math.min(spreadIndex(MUSHAF_PAGE_COUNT), indexRef.current + delta));
      if (next === indexRef.current) return;
      jumpToPage(twoUp ? (next === 0 ? 1 : next * 2) : next + 1);
    };
    win.addEventListener('keydown', onKey);
    return () => win.removeEventListener?.('keydown', onKey);
  }, [jumpToPage, spreadIndex, twoUp]);

  return (
    <View style={styles.pagerRoot}>
      <MushafWidthCalibrator family={mushafFace(script).family} />
      <FlatList
        ref={listRef}
        testID="mushaf-pager"
        style={styles.pager}
        horizontal
        pagingEnabled
        scrollEnabled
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
const MushafPageSlot = memo(function MushafPageSlot({ pageNumber, translationId, script, onRegisterVerses, ...rest }: PageSlotProps) {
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
}

const MushafPageView = memo(function MushafPageView({
  page,
  isLoading = false,
  width,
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
}: PageViewProps) {
  const j = useJariya();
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
  const face = mushafFace(script);
  const headers = useMemo(() => page.lines.filter((line) => lineStartsSurah(line)).length, [page.lines]);
  const isOddPage = page.pageNumber % 2 === 1;

  return (
    <View
      testID={`mushaf-page-${page.pageNumber}`}
      style={[styles.page, { width, paddingTop: top, paddingBottom: bottom, backgroundColor: style.page }]}
    >
      {/* Tactile open-book inner spine shadow along the binding edge */}
      <View
        pointerEvents="none"
        style={[
          styles.spine,
          isOddPage ? styles.spineLeft : styles.spineRight,
          { backgroundColor: style.spine },
        ]}
      />
      <View style={[styles.chrome, { borderBottomColor: `${style.rule}44` }]}>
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
          containerWidth={Math.max(0, width - 36)}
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
      <View style={styles.bottomBar}>
        <MushafPageFooter pageNumber={page.pageNumber} />
      </View>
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
    <View style={[styles.lines, { gap: fit?.leading ?? 0 }]}>
      {page.lines.map((line) => {
        const startsSurah = lineStartsSurah(line);
        const surahId = chapterIdOf(line.verseKeys[0] ?? `${chapter}:1`);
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
/** The print writes the surah heading with the word "سورة", matching the reference Mushaf. */
const SURAH_BANNER_PREFIX = 'سُورَةُ ';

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
  style,
}: {
  chapter: Chapter | undefined;
  chapterId: number;
  showBismillah: boolean;
  fit: MushafPageFit | null;
  family: string;
  style: ReturnType<typeof getMushafStyle>;
}) {
  const lineBox = fit?.lineBox ?? 34;
  const fontSize = fit?.fontSize ?? 20;
  const banner = Math.round(lineBox * 1.1);
  return (
    <View testID="mushaf-chapter-header" style={{ height: fit?.headerBox, flexShrink: 0, justifyContent: 'center', overflow: 'hidden' }}>
      <SurahBanner name={`${SURAH_BANNER_PREFIX}${chapter?.nameArabic ?? chapterId}`} style={style} height={banner} />
      {showBismillah && (
        <Text
          accessibilityLanguage="ar"
          allowFontScaling={false}
          style={{
            fontFamily: family,
            fontSize: Math.min(fontSize * 1.05, 24),
            lineHeight: lineBox,
            textAlign: 'center',
            writingDirection: 'rtl',
            color: style.ink,
          }}
        >
          {uthmanicHafsText(MUSHAF_BISMILLAH)}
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
  skeletonWrap: { flex: 1, paddingHorizontal: 22, justifyContent: 'space-evenly', alignItems: 'center' },
  skeletonBar: { height: 14, borderRadius: 7, opacity: 0.14 },
});
