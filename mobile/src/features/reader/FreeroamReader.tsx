import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePlayer } from '../../audio/player';
import { StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { FlashList, type ListRenderItem, type ViewToken } from '@shopify/flash-list';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { prefetchAdjacentPages, useChapters } from '../../api/queries';
import type { TafsirReadingStyle } from '../../theme/readingStyles';
import { useA11y } from '../../ui/a11y';
import { haptics } from '../../haptics';
import { hintDid } from '../hints/store';
import { useAyahSelection } from './ayahSelection';
import type { AutoScrollSpeed } from './dock/types';
import { usePacedAutoScroll } from './ReaderShell';
import { FreeroamHeader } from './freeroam/FreeroamHeader';
import { FreeroamPage } from './freeroam/FreeroamPage';
import { useAdaptiveChrome } from './freeroam/chromeMotion';
import { ZoomReadout } from './freeroam/ZoomReadout';
import { useFreeroamPosition, type FreeroamPosition } from './freeroam/useFreeroamPosition';
import { usePinchReflow } from './freeroam/usePinchReflow';
import { useOpenedSurah } from './freeroam/useOpenedSurah';
import { useRecitedAyah } from './freeroam/useRecitedAyah';
import { useTimedAutoScroll } from './freeroam/useTimedAutoScroll';
import { recitedForPage, startPageOf } from './freeroam/recitedPage';
import { ReturnPill } from './freeroam/ReturnPill';
import { useChromePalette } from './freeroam/chromePalette';
import type { AyahBand } from './freeroam/ayahBand';
import { TranslationCard, type CardAnchor } from './freeroam/TranslationCard';
import { INDOPAK_16_EDITION, MADANI_EDITION, convertPage, mushafEdition, pageForLocation, type MushafEditionId } from './mushafEditions';
import { useMushafStyle } from './mushafStyles';
import { setReadingPlaceSource, useModeSwitchHeight } from './ReadingModeSwitch';
import { HEADER_BAR_HEIGHT, HEADER_GAP } from './freeroam/FreeroamHeaderSwift';
import { MODE_CAPSULE_HEIGHT } from './swift/ReadingModeSwitchSwift';
import { readerSwiftUI } from '../../ui/swift/readerLook';
import { useReaderSettings, type HighlightStyle, type Script } from './readerSettings';
import { useContentDimensions } from '../../ui/primitives/contentWidth';

/** Room the header strip takes under the status bar before it has been measured. */
const HEADER_ESTIMATE = 64;
/** Where the Return pill floats: clear of the open bar, or of the compact bar capsule. */
const RETURN_ABOVE_BAR = 96;
/** How far past the header or bar the tapped ayah may drift before its card lets go. */
const CARD_LEAVE_SLACK = 24;
const RETURN_ABOVE_COMPACT = 84;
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
  /** The ayah in view, for the reader's Play and for saving the place. */
  onVerseInView?: (chapter: number, verse: number) => void;
  /** The "Aa Page" panel's auto-scroll speed. */
  autoScrollSpeed?: AutoScrollSpeed;
  /** The scroll stopped by itself (a drag, playback): the panel goes back to Off. */
  onAutoScrollStopped?: () => void;
  /** The header tucked away (recitation, reading on down) or came back, so the dock can follow it. */
  onChromeTucked?: (tucked: boolean) => void;
  /** Bumped by the screen (the dock's pill) to open the tucked header and dock again. */
  revealRequest?: number;
}

/**
 * Freeroam: the whole Quran as one continuous scroll of printed pages, a page divider between each.
 * Pinch to zoom reflows the text; zoomed all the way out it is the fixed 15-line Mushaf page.
 */
/** Frames to wait after a new zoom for the reflowed page under the fingers to be measured. */
const PIN_FRAMES = 2;

function afterFrames(count: number, run: () => void) {
  if (count <= 0) run();
  else requestAnimationFrame(() => afterFrames(count - 1, run));
}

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
  onVerseInView,
  autoScrollSpeed = 'off',
  onAutoScrollStopped,
  onChromeTucked,
  revealRequest = 0,
}: FreeroamReaderProps) {
  const { width } = useContentDimensions();
  const insets = useSafeAreaInsets();
  const style = useMushafStyle(useReaderSettings((s) => s.mushafStyle));
  const palette = useChromePalette();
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
  const position = useFreeroamPosition(startPage);
  // FlashList reads initialScrollIndex once, so a change of print (IndoPak has its own page
  // numbers) remounts the list at the page of the new print that starts with the same words.
  const [openedAt, setOpenedAt] = useState(() => ({ editionId: edition.id, index: startPage - 1 }));
  if (openedAt.editionId !== edition.id) {
    const from = openedAt.editionId === 'indopak16' ? INDOPAK_16_EDITION : MADANI_EDITION;
    setOpenedAt({ editionId: edition.id, index: convertPage(from, edition, position.page) - 1 });
  }
  const startIndex = openedAt.index;
  const { reduceMotion } = useA11y();
  // Where the text under the fingers sat when a pinch let go: its page, and how far down that page.
  const pinnedRef = useRef<{ index: number; fraction: number; fingerY: number } | null>(null);
  const listRef = useRef<React.ComponentRef<typeof FlashList<number>>>(null);
  const offsetRef = useRef(0);
  const { zoom, pinching, hud, gesture, previewStyle, onLayout } = usePinchReflow({
    onBeforeCommit: (pinnedY, fingerY) => {
      pinnedRef.current = null;
      const list = listRef.current;
      if (!list || typeof list.getLayout !== 'function') return;
      const y = offsetRef.current + pinnedY - (list.getFirstItemOffset?.() ?? 0);
      let index = Math.max(0, list.getFirstVisibleIndex?.() ?? 0);
      let layout = list.getLayout(index);
      while (layout && y < layout.y && index > 0) layout = list.getLayout(--index);
      for (let next = list.getLayout(index + 1); layout && next && y >= layout.y + layout.height; next = list.getLayout(index + 1)) {
        index += 1;
        layout = next;
      }
      if (!layout || layout.height <= 0) return;
      pinnedRef.current = { index, fraction: Math.min(1, Math.max(0, (y - layout.y) / layout.height)), fingerY };
    },
    // Once the reflowed page under the fingers has been measured, scroll so the same place in it is
    // back under them; the text stays a ghost until then, so the jump is never seen.
    onCommitted: () => {
      const pin = pinnedRef.current;
      pinnedRef.current = null;
      const list = listRef.current;
      if (!pin || !list) return;
      return new Promise<void>((resolve) => {
        afterFrames(PIN_FRAMES, () => {
          const layout = list.getLayout?.(pin.index);
          if (layout && layout.height > 0) {
            const y = (list.getFirstItemOffset?.() ?? 0) + layout.y + pin.fraction * layout.height;
            list.scrollToOffset({ offset: Math.max(0, y - pin.fingerY), animated: false });
          }
          resolve();
        });
      });
    },
  });
  // Reading on down tucks the header and bar away; pulling up, or reaching the top, brings them back.
  const { compact, onOffset, reveal, tuck } = useAdaptiveChrome();
  const [tapped, setTapped] = useState<{ verseKey: string; page: number } | null>(null);
  // The Translation card: open or not, and where its ayah was tapped. It is never persisted.
  const [cardOpen, setCardOpen] = useState(false);
  const [cardAnchor, setCardAnchor] = useState<CardAnchor | null>(null);
  const scrollY = useSharedValue(0);
  // Tapping an ayah selects it, lighting the whole ayah; tapping it again, or another, moves on.
  // An open card follows the tap to the new ayah.
  // The page is read from a ref: were it a dependency, every mounted page would be handed a new
  // handler, and draw itself again, each time the reading crosses into the next page.
  const pageRef = useRef(position.page);
  useEffect(() => {
    pageRef.current = position.page;
  }, [position.page]);
  const handleVersePress = useCallback(
    (verseKey: string, pageY?: number, band?: AyahBand) => {
      hintDid('reader.ayah');
      void haptics.select();
      // A tap brings the tucked header and dock back, as well as selecting the ayah.
      reveal();
      setTapped((previous) => (previous?.verseKey === verseKey ? null : { verseKey, page: pageRef.current }));
      // The meaning ribbon reads the same tap from the shared selection.
      if (useAyahSelection.getState().tapSelects) useAyahSelection.getState().toggle(verseKey);
      setCardAnchor(pageY === undefined ? null : { y: pageY, band, scroll: offsetRef.current });
    },
    [reveal],
  );
  // Tapping the paper outside any ayah puts the card away; it never selects anything.
  // It also brings the tucked header and dock back.
  const closeCard = useCallback(() => {
    setCardOpen(false);
    reveal();
  }, [reveal]);
  // A new zoom reflows every line, so the tap point no longer marks the ayah: dock the card instead.
  const [anchorZoom, setAnchorZoom] = useState(zoom);
  if (anchorZoom !== zoom) {
    setAnchorZoom(zoom);
    setCardAnchor(null);
  }
  const [contentHeight, setContentHeight] = useState(0);
  // The recitation starting tucks the header and bar; pausing or ending brings them back.
  const playing = usePlayer((s) => s.playing || s.interlude);
  useEffect(() => {
    if (playing) tuck();
    else reveal();
  }, [playing, tuck, reveal]);
  // The dock at the bottom tucks and returns with the header.
  useEffect(() => {
    onChromeTucked?.(compact);
  }, [compact, onChromeTucked]);
  useEffect(() => () => onChromeTucked?.(false), [onChromeTucked]);
  const [seenReveal, setSeenReveal] = useState(revealRequest);
  if (seenReveal !== revealRequest) {
    setSeenReveal(revealRequest);
    reveal();
  }
  const { onViewableChange } = position;
  const modeSwitchHeight = useModeSwitchHeight();
  // The glass bar and the switch capsule under it have fixed sizes, so the line under them is exact;
  // the plain strip grows with the switch's measured height.
  const headerHeight = readerSwiftUI()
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
  const closeCardIfGoneRef = useRef<() => void>(() => {});
  // Set once the opened-surah hold exists (below): a scroll that was not a drag can end it too.
  const noteOpenedOffsetRef = useRef<(offset: number) => void>(() => {});
  const contentSizeRef = useRef(0);
  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    offsetRef.current = event.nativeEvent.contentOffset.y;
    noteOpenedOffsetRef.current(offsetRef.current);
    scrollY.set(offsetRef.current);
    closeCardIfGoneRef.current();
    // A page measured taller or shorter than guessed moves the list by itself; the bar must not
    // take that for the Learner scrolling, or it flicks in and out.
    const size = event.nativeEvent.contentSize?.height ?? 0;
    const corrected = size > 0 && contentSizeRef.current > 0 && Math.abs(size - contentSizeRef.current) > 1;
    if (size > 0) contentSizeRef.current = size;
    onOffset(offsetRef.current, corrected);
    probe();
    checkRecitedRef.current();
    // Some scroll events (a programmatic jump, the web) arrive without sizes.
    const next = event.nativeEvent.contentSize?.height;
    if (!next) return;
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
  const { height: windowHeight } = useContentDimensions();
  const {
    recitedVerseKey,
    noteUserDrag: noteRecitedDrag,
    away: recitedAway,
    checkInView: checkRecitedInView,
    returnToRecited,
    recitedMiddle,
  } = useRecitedAyah({
    script,
    listRef: listRef as never,
    offsetRef,
    viewTop: probeTop,
    viewBottom: windowHeight - bottom,
    openedChapter: chapter,
    reduceMotion,
    zoom,
    width,
    tajweed,
  });
  useEffect(() => {
    checkRecitedRef.current = checkRecitedInView;
  }, [checkRecitedInView]);
  // Opened on a surah or an ayah: go to that ayah's line and treat it as the place in view.
  const opened = useOpenedSurah({
    chapter,
    // A malformed ayah (0, NaN from ?verse=abc) means the surah alone, as it did before ayah links landed.
    verse: initialVerse && initialVerse >= 1 ? initialVerse : 1,
    page: startPage,
    // A page link means the top of that page; an ayah (or a surah alone, or a bookmark's page and ayah)
    // means that ayah's line.
    enabled: !(initialPage && initialPage >= 1) || (!!initialVerse && initialVerse >= 1),
    script,
    listRef: listRef as never,
    viewTop: probeTop,
    currentPage: position.page,
  });
  const releaseOpened = opened.release;
  const noteOpenedOffset = opened.noteOffset;
  useEffect(() => {
    noteOpenedOffsetRef.current = noteOpenedOffset;
  }, [noteOpenedOffset]);
  const inViewChapter = opened.chapter ?? position.chapter;
  const inViewVerse = opened.chapter ? opened.verse : position.verse;
  const playingVerseKey = recitedVerseKey;
  // Only the page the Recited ayah starts on (and the next, in case the ayah runs over) is told
  // about it. The other mounted pages keep the same props, so their memo holds and they do not
  // re-render each time the recitation moves to the next ayah.
  const recitedPage = useMemo(() => startPageOf(edition, playingVerseKey), [edition, playingVerseKey]);
  const onScrollBeginDrag = useCallback(() => {
    autoScroll.noteUserDrag();
    noteRecitedDrag();
    releaseOpened();
  }, [autoScroll, noteRecitedDrag, releaseOpened]);
  // Stopping Auto Scroll brings the chrome back, ready for the next thing the reader wants to do.
  const autoRunning = autoScroll.running;
  const wasRunning = useRef(false);
  useEffect(() => {
    if (wasRunning.current && !autoRunning) reveal();
    wasRunning.current = autoRunning;
  }, [autoRunning, reveal]);
  // A tap only stands for the Translation button while it is still on or next to the page in view.
  const tappedVerseKey = tapped && Math.abs(tapped.page - position.page) <= 1 ? tapped.verseKey : null;
  // The card reads the Recited ayah while recitation plays, else the Selected ayah, else the Ayah in view;
  // only a Selected ayah anchors it (and lights the spotlight) beside its own lines.
  const cardVerseKey = recitedVerseKey ?? tappedVerseKey ?? `${inViewChapter || chapter}:${inViewVerse ?? 1}`;
  // The Recited ayah anchors the card too once its page is measured, so the spotlight follows recitation.
  const recitedAnchor = useMemo<CardAnchor | null>(() => {
    if (!cardOpen || !recitedVerseKey) return null;
    const middle = recitedMiddle();
    // In content coordinates (as if unscrolled): the card subtracts the live scroll as it rides.
    return middle === null ? null : { y: middle, scroll: 0 };
  }, [cardOpen, recitedVerseKey, recitedMiddle]);
  const liveAnchor = recitedVerseKey ? recitedAnchor : tappedVerseKey ? cardAnchor : null;
  const barTop = windowHeight - bottom;
  // Once its ayah scrolls out from between the header and the bar, the card has nothing to explain.
  useEffect(() => {
    closeCardIfGoneRef.current = () => {
      if (!cardOpen || !liveAnchor) return;
      const y = liveAnchor.y - (offsetRef.current - liveAnchor.scroll);
      if (y < headerHeight - CARD_LEAVE_SLACK || y > barTop + CARD_LEAVE_SLACK) setCardOpen(false);
    };
  }, [cardOpen, liveAnchor, headerHeight, barTop]);
  // The mode switch asks which ayah is in view through this, so Study or Mushaf opens on it.
  useEffect(() => {
    setReadingPlaceSource(() => (inViewChapter > 0 && inViewVerse ? { chapter: inViewChapter, verse: inViewVerse } : null));
    if (inViewChapter > 0 && inViewVerse) onVerseInView?.(inViewChapter, inViewVerse);
    return () => setReadingPlaceSource(null);
  }, [inViewChapter, inViewVerse, onVerseInView]);
  usePacedAutoScroll(autoScroll, autoScrollSpeed, () => onAutoScrollStopped?.());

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
        urgent={Math.abs(item - position.page) <= 1}
        width={width}
        script={script}
        tajweed={tajweed}
        readerStyle={readerStyle}
        highlightStyle={highlightStyle}
        playingVerseKey={recitedForPage(item, recitedPage, playingVerseKey)}
        startingVerseKey={startingVerseKey}
        selectedVerseKey={tapped?.verseKey ?? null}
        onVersePress={handleVersePress}
        onBlankPress={closeCard}
        fontScale={fontScale}
      />
    ),
    [zoom, position.page, width, script, tajweed, readerStyle, highlightStyle, playingVerseKey, recitedPage, startingVerseKey, tapped, handleVersePress, closeCard, fontScale],
  );

  const shownChapter = inViewChapter || chapter;
  const chapterName = chapters?.find((entry) => entry.id === shownChapter)?.nameSimple ?? `Surah ${shownChapter}`;

  // The screen hands over new functions whenever it renders; the header gets ones that never change,
  // so its glass is only drawn again when what it says has changed.
  const headerActions = useRef({ onClose, onOpenMap, onSearch, onSwitchLayout });
  useEffect(() => {
    headerActions.current = { onClose, onOpenMap, onSearch, onSwitchLayout };
  }, [onClose, onOpenMap, onSearch, onSwitchLayout]);
  const headerBack = useCallback(() => headerActions.current.onClose(), []);
  const headerMap = useCallback(() => headerActions.current.onOpenMap(), []);
  const headerSearch = useCallback(() => headerActions.current.onSearch?.(), []);
  const headerLayout = useCallback(() => headerActions.current.onSwitchLayout(), []);

  const list = (
    <Animated.View style={[styles.fill, previewStyle]} onLayout={onLayout}>
      <FlashList
        key={edition.id}
        ref={listRef}
        testID="freeroam-list"
        onScroll={onScroll}
        scrollEventThrottle={32}
        // iOS scrolls a list to its start when the top of the screen is tapped: here that is page 1,
        // hundreds of pages from the Learner's place.
        scrollsToTop={false}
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
          onBack={headerBack}
          onOpenJuz={headerMap}
          onOpenPage={headerMap}
          onOpenSurah={headerMap}
          onSwitchLayout={headerLayout}
          onSearch={onSearch ? headerSearch : undefined}
          compact={compact}
          onReveal={reveal}
          modeSwitch
        />
      </View>
      {cardOpen && (
        <TranslationCard
          verseKey={cardVerseKey}
          anchor={liveAnchor}
          scrollY={scrollY}
          headerBottom={compact ? insets.top + COMPACT_HEADER : headerHeight}
          barTop={barTop}
          palette={palette}
          style={style}
          hidden={pinching}
          onClose={closeCard}
        />
      )}
      {recitedVerseKey && recitedAway && (
        <ReturnPill
          verseKey={recitedVerseKey}
          direction={recitedAway}
          palette={palette}
          bottom={insets.bottom + (compact ? RETURN_ABOVE_COMPACT : RETURN_ABOVE_BAR)}
          onPress={returnToRecited}
        />
      )}
      <ZoomReadout hud={hud} gridLines={edition.gridLines} top={headerHeight + 12} style={style} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { position: 'absolute', top: 0, left: 0, right: 0 },
  bar: { position: 'absolute', bottom: 0, left: 0, right: 0 },
});
