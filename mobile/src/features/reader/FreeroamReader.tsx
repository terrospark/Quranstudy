import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { FlashList, type ListRenderItem, type ViewToken } from '@shopify/flash-list';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { prefetchAdjacentPages, useChapters } from '../../api/queries';
import type { TafsirReadingStyle } from '../../theme/readingStyles';
import { useA11y } from '../../ui/a11y';
import { haptics } from '../../haptics';
import { FreeroamBar } from './freeroam/FreeroamBar';
import { FreeroamHeader } from './freeroam/FreeroamHeader';
import { FreeroamPage } from './freeroam/FreeroamPage';
import { useAdaptiveChrome } from './freeroam/chromeMotion';
import { ZoomReadout } from './freeroam/ZoomReadout';
import { useFreeroamPosition, type FreeroamPosition } from './freeroam/useFreeroamPosition';
import { usePinchReflow } from './freeroam/usePinchReflow';
import { useOpenedSurah } from './freeroam/useOpenedSurah';
import { useRecitedAyah } from './freeroam/useRecitedAyah';
import { useTimedAutoScroll } from './freeroam/useTimedAutoScroll';
import { ReturnPill } from './freeroam/ReturnPill';
import { chromePalette } from './freeroam/chromePalette';
import { PrototypeSwitcher, TranslationCardPrototype, useCardVariant } from './freeroam/translationCard.prototype';
import { Alert } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { INDOPAK_16_EDITION, MADANI_EDITION, convertPage, mushafEdition, pageForLocation, type MushafEditionId } from './mushafEditions';
import { getMushafStyle } from './mushafStyles';
import { setReadingPlaceSource, useModeSwitchHeight } from './ReadingModeSwitch';
import { HEADER_BAR_HEIGHT, HEADER_GAP } from './freeroam/FreeroamHeaderSwift';
import { MODE_CAPSULE_HEIGHT } from './swift/ReadingModeSwitchSwift';
import { swiftUIScreens } from '../../ui/swift/available';
import { useReaderSettings, type HighlightStyle, type Script } from './readerSettings';

/** Room the header strip takes under the status bar before it has been measured. */
const HEADER_ESTIMATE = 64;
/** Where the Return pill floats: clear of the open bar, or of the compact bar capsule. */
const RETURN_ABOVE_BAR = 96;
const RETURN_ABOVE_COMPACT = 64;
/** The compact header capsule's height plus its gap, under the status bar. */
const COMPACT_HEADER = 48;
const VIEWABILITY = { itemVisiblePercentThreshold: 10 } as const;

export interface FreeroamReaderProps {
  /** The surah the reader was opened on. */
  chapter: number;
  initialVerse?: number;
  /** A printed page to open on, in `initialPrint`'s numbering (Madani when absent). */
  initialPage?: number;
  initialPrint?: MushafEditionId;
  script: Script;
  tajweed: boolean;
  fontScale: number;
  readerStyle: TafsirReadingStyle;
  highlightStyle: HighlightStyle;
  startingVerseKey: string | null;
  /** Room under the last page for the bar. */
  bottom: number;
  onClose: () => void;
  onOpenMap: () => void;
  /** Opens Quran search. */
  onSearch?: () => void;
  onSwitchLayout: () => void;
  /** Reports the page, juz and surah at the top of the screen as the reader scrolls. */
  onPositionChange?: (position: Pick<FreeroamPosition, 'page' | 'juz' | 'chapter'>) => void;
}

/**
 * Freeroam: the whole Quran as one continuous scroll of printed pages, a page divider between each.
 * Pinch to zoom reflows the text; zoomed all the way out it is the fixed 15-line Mushaf page.
 */
export function FreeroamReader({
  chapter,
  initialVerse,
  initialPage,
  initialPrint,
  script,
  tajweed,
  fontScale,
  readerStyle,
  highlightStyle,
  startingVerseKey,
  bottom,
  onClose,
  onOpenMap,
  onSearch,
  onSwitchLayout,
  onPositionChange,
}: FreeroamReaderProps) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const style = getMushafStyle(useReaderSettings((s) => s.mushafStyle));
  const palette = useMemo(() => chromePalette(style), [style]);
  const { data: chapters } = useChapters();
  const edition = mushafEdition(script);
  const pages = useMemo(() => Array.from({ length: edition.pageCount }, (_, index) => index + 1), [edition.pageCount]);

  const startPage = useMemo(() => {
    if (initialPage && initialPage >= 1) {
      return convertPage(initialPrint === 'indopak16' ? INDOPAK_16_EDITION : MADANI_EDITION, edition, initialPage);
    }
    if (initialVerse) return pageForLocation(edition, chapter, initialVerse);
    return edition.chapterStartPages[chapter - 1] ?? 1;
  }, [chapter, edition, initialPage, initialPrint, initialVerse]);
  const [startIndex] = useState(() => startPage - 1);

  const position = useFreeroamPosition(startPage);
  const { reduceMotion } = useA11y();
  const { zoom, hudZoom, gesture, previewStyle, onLayout } = usePinchReflow();
  const [tapped, setTapped] = useState<{ verseKey: string; page: number } | null>(null);
  // PROTOTYPE: the Translation card, where it was opened, and the scroll it rides on.
  const cardVariant = useCardVariant();
  const [cardOpen, setCardOpen] = useState(false);
  const [cardAnchor, setCardAnchor] = useState<{ y: number | null; scroll: number }>({ y: null, scroll: 0 });
  const scrollY = useSharedValue(0);
  // Tapping an ayah selects it, lighting the whole ayah; tapping it again, or another, moves on.
  const handleVersePress = useCallback(
    (verseKey: string, y?: number) => {
      void haptics.select();
      setTapped((previous) => (previous?.verseKey === verseKey ? null : { verseKey, page: position.page }));
      setCardAnchor({ y: y ?? null, scroll: offsetRef.current });
    },
    [position.page],
  );

  const listRef = useRef<React.ComponentRef<typeof FlashList<number>>>(null);
  const offsetRef = useRef(0);
  // PROTOTYPE: a new zoom reflows the page, so the tap point is stale; re-anchor under the header.
  useEffect(() => setCardAnchor({ y: null, scroll: offsetRef.current }), [zoom]);
  const [contentHeight, setContentHeight] = useState(0);
  // Reading on down tucks the header and bar away; pulling up, or reaching the top, brings them back.
  const { compact, onOffset, reveal } = useAdaptiveChrome();
  const { onViewableChange } = position;
  const modeSwitchHeight = useModeSwitchHeight();
  // The glass bar and the switch capsule under it have fixed sizes, so the line under them is exact;
  // the plain strip grows with the switch's measured height.
  const headerHeight = swiftUIScreens()
    ? insets.top + 6 + HEADER_BAR_HEIGHT + HEADER_GAP + MODE_CAPSULE_HEIGHT + 8
    : insets.top + HEADER_ESTIMATE + modeSwitchHeight;
  // The line the header and Play read: just under the open header, or under the compact capsule.
  const probeTop = compact ? insets.top + COMPACT_HEADER : headerHeight;
  // Finds the page under that line from the list's measured page layouts, and how far down it the line is.
  const probe = useCallback(() => {
    const list = listRef.current;
    if (!list || typeof list.getLayout !== 'function') return false;
    const y = offsetRef.current + probeTop - (list.getFirstItemOffset?.() ?? headerHeight);
    let index = Math.max(0, list.getFirstVisibleIndex?.() ?? 0);
    let layout = list.getLayout(index);
    if (!layout) return false;
    while (layout && y < layout.y && index > 0) layout = list.getLayout(--index);
    for (let next = list.getLayout(index + 1); layout && next && y >= layout.y + layout.height; next = list.getLayout(index + 1)) {
      index += 1;
      layout = next;
    }
    if (!layout || layout.height <= 0) return false;
    // Rounded to a twentieth of a page (about a line), so scrolling within a line does not re-render.
    const fraction = Math.round(Math.min(1, Math.max(0, (y - layout.y) / layout.height)) * 20) / 20;
    onViewableChange([index + 1], fraction);
    return true;
  }, [headerHeight, onViewableChange, probeTop]);
  const checkRecitedRef = useRef<() => void>(() => {});
  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    offsetRef.current = event.nativeEvent.contentOffset.y;
    scrollY.value = offsetRef.current;
    onOffset(offsetRef.current);
    probe();
    checkRecitedRef.current();
    const next = event.nativeEvent.contentSize.height;
    // Pages are measured as they scroll in, so the total drifts; only a real change is worth a render.
    setContentHeight((previous) => (Math.abs(next - previous) > next * 0.02 ? next : previous));
  }, [onOffset, probe, scrollY]);
  // Juz are uneven in pages, so a juz's height is its share of the pages times the whole scroll.
  const juzStart = edition.juzStartPages;
  const juzIndex = Math.max(0, juzStart.findLastIndex((start) => start <= position.page));
  const juzPages = (juzStart[juzIndex + 1] ?? edition.pageCount + 1) - juzStart[juzIndex];
  const juzRemaining = Math.min(1, Math.max(0, ((juzStart[juzIndex + 1] ?? edition.pageCount + 1) - position.page) / juzPages));
  const pxPerPage = contentHeight > 0 ? contentHeight / edition.pageCount : width * 1.6;
  const autoScroll = useTimedAutoScroll(listRef, {
    pxPerJuz: pxPerPage * (edition.pageCount / 30),
    offsetRef,
    remainingPx: juzRemaining * juzPages * pxPerPage,
    reduceMotion,
  });
  // The Recited ayah glows wherever it is, and the page follows it unless the Learner just scrolled.
  const { height: windowHeight } = useWindowDimensions();
  const {
    recitedVerseKey,
    noteUserDrag: noteRecitedDrag,
    away: recitedAway,
    checkInView: checkRecitedInView,
    returnToRecited,
  } = useRecitedAyah({
    script,
    listRef: listRef as never,
    offsetRef,
    viewTop: probeTop,
    viewBottom: windowHeight - bottom,
    reduceMotion,
  });
  useEffect(() => {
    checkRecitedRef.current = checkRecitedInView;
  }, [checkRecitedInView]);
  // Opened on a surah alone (the surah list): go to its first line and treat it as the surah in view.
  const opened = useOpenedSurah({
    chapter,
    page: startPage,
    enabled: !initialVerse && !(initialPage && initialPage >= 1),
    script,
    listRef: listRef as never,
    viewTop: probeTop,
    currentPage: position.page,
  });
  const releaseOpened = opened.release;
  const inViewChapter = opened.chapter ?? position.chapter;
  const inViewVerse = opened.chapter ? 1 : position.verse;
  const playingVerseKey = recitedVerseKey;
  const onScrollBeginDrag = useCallback(() => {
    autoScroll.noteUserDrag();
    noteRecitedDrag();
    releaseOpened();
  }, [autoScroll, noteRecitedDrag, releaseOpened]);
  // Starting recitation from a selected ayah hands the light to the Recited ayah.
  const onPlay = useCallback(() => setTapped(null), []);
  // Stopping Auto Scroll brings the chrome back, ready for the next thing the reader wants to do.
  const autoRunning = autoScroll.running;
  const wasRunning = useRef(false);
  useEffect(() => {
    if (wasRunning.current && !autoRunning) reveal();
    wasRunning.current = autoRunning;
  }, [autoRunning, reveal]);
  // A tap only stands for the Translation button while it is still on or next to the page in view.
  const tappedVerseKey = tapped && Math.abs(tapped.page - position.page) <= 1 ? tapped.verseKey : null;
  // Play, Bookmarks and Share act on the Selected ayah (in its own surah), else on the Ayah in view.
  const [selectedChapter, selectedVerse] = tappedVerseKey ? tappedVerseKey.split(':').map(Number) : [0, null];
  const actingChapter = selectedChapter || inViewChapter || chapter;
  const visibleVerse = useCallback(() => selectedVerse ?? inViewVerse, [selectedVerse, inViewVerse]);
  // The mode switch asks which ayah is in view through this, so Study or Mushaf opens on it.
  useEffect(() => {
    setReadingPlaceSource(() => (inViewChapter > 0 && inViewVerse ? { chapter: inViewChapter, verse: inViewVerse } : null));
    return () => setReadingPlaceSource(null);
  }, [inViewChapter, inViewVerse]);

  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: ViewToken<number>[] }) => {
      const visible = viewableItems.map((token) => token.item).filter((page): page is number => typeof page === 'number');
      if (visible.length === 0) return;
      // Before the pages are measured there is no line to read, so the topmost page stands in.
      if (!probe()) onViewableChange(visible);
      if (typeof prefetchAdjacentPages === 'function') prefetchAdjacentPages(Math.min(...visible), undefined, edition);
    },
    [edition, onViewableChange, probe],
  );

  useEffect(() => {
    if (inViewChapter > 0) onPositionChange?.({ page: position.page, juz: position.juz, chapter: inViewChapter });
  }, [onPositionChange, position.page, position.juz, inViewChapter]);

  const renderItem = useCallback<ListRenderItem<number>>(
    ({ item }) => (
      <FreeroamPage
        pageNumber={item}
        zoom={zoom}
        width={width}
        script={script}
        tajweed={tajweed}
        readerStyle={readerStyle}
        highlightStyle={highlightStyle}
        playingVerseKey={playingVerseKey}
        startingVerseKey={startingVerseKey}
        selectedVerseKey={tapped?.verseKey ?? null}
        onVersePress={handleVersePress}
        fontScale={fontScale}
      />
    ),
    [zoom, width, script, tajweed, readerStyle, highlightStyle, playingVerseKey, startingVerseKey, tapped, handleVersePress, fontScale],
  );

  const shownChapter = inViewChapter || chapter;
  const chapterName = chapters?.find((entry) => entry.id === shownChapter)?.nameSimple ?? `Surah ${shownChapter}`;

  const list = (
    <Animated.View style={[styles.fill, previewStyle]} onLayout={onLayout}>
      <FlashList
        ref={listRef}
        testID="freeroam-list"
        onScroll={onScroll}
        scrollEventThrottle={32}
        onScrollBeginDrag={onScrollBeginDrag}
        data={pages}
        extraData={renderItem}
        keyExtractor={String}
        renderItem={renderItem}
        initialScrollIndex={startIndex > 0 ? startIndex : undefined}
        initialScrollIndexParams={{ viewOffset: -headerHeight }}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={VIEWABILITY}
        drawDistance={1200}
        contentContainerStyle={{ paddingTop: headerHeight, paddingBottom: bottom }}
      />
    </Animated.View>
  );

  return (
    <View style={[styles.fill, { backgroundColor: style.page }]}>
      <View style={styles.fill}>
        {gesture ? <GestureDetector gesture={gesture}>{list}</GestureDetector> : list}
      </View>
      <View style={styles.header} pointerEvents="box-none">
        <FreeroamHeader
          page={position.page}
          juz={position.juz}
          chapterName={chapterName}
          onBack={onClose}
          onOpenJuz={onOpenMap}
          onOpenPage={onOpenMap}
          onOpenSurah={onOpenMap}
          onSwitchLayout={onSwitchLayout}
          onSearch={onSearch}
          compact={compact}
          onReveal={reveal}
          modeSwitch
        />
      </View>
      <View style={styles.bar} pointerEvents="box-none">
        <FreeroamBar
          chapter={actingChapter}
          visibleVerse={visibleVerse}
          page={position.page}
          tappedVerseKey={tappedVerseKey}
          juzRemaining={juzRemaining}
          autoScroll={autoScroll}
          compact={compact}
          onPlay={onPlay}
          translation={{
            open: cardOpen,
            toggle: () => {
              void haptics.select();
              if (!cardOpen) setCardAnchor((a) => (tapped ? a : { y: null, scroll: offsetRef.current }));
              setCardOpen((o) => !o);
            },
          }}
        />
      </View>
      {cardOpen && (
        <TranslationCardPrototype
          variant={cardVariant}
          // While recitation plays the card follows the Recited ayah; otherwise the Selected ayah, else the Ayah in view.
          verseKey={recitedVerseKey ?? tappedVerseKey ?? `${inViewChapter || chapter}:${inViewVerse ?? 1}`}
          palette={palette}
          page={style.page}
          ink={style.ink}
          isDark={style.isDark}
          anchorY={recitedVerseKey ? null : cardAnchor.y}
          scrollAtOpen={recitedVerseKey ? offsetRef.current : cardAnchor.scroll}
          scrollY={scrollY}
          headerBottom={headerHeight}
          barTop={windowHeight - bottom}
          onClose={() => setCardOpen(false)}
          onShare={() => Alert.alert('Share', 'Prototype: shares this ayah card.')}
        />
      )}
      <PrototypeSwitcher top={insets.top + 2} />
      {recitedVerseKey && recitedAway && (
        <ReturnPill
          verseKey={recitedVerseKey}
          direction={recitedAway}
          palette={palette}
          bottom={insets.bottom + (compact ? RETURN_ABOVE_COMPACT : RETURN_ABOVE_BAR)}
          onPress={returnToRecited}
        />
      )}
      <ZoomReadout zoom={hudZoom} gridLines={edition.gridLines} top={headerHeight + 12} style={style} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { position: 'absolute', top: 0, left: 0, right: 0 },
  bar: { position: 'absolute', bottom: 0, left: 0, right: 0 },
});
