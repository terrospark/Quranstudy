import { useFocusEffect } from 'expo-router';
import { DOCK_BOTTOM_GAP, isSidewaysPhone, readerHasRail, uprightPageBottom } from './mushafLayout';
import { pageEndRuns, startCovers } from './studyStart';
import { router } from '../../navigation/router';
import { playOrToggleAyah } from './ayahActions';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { FlashList, type ListRenderItem } from '@shopify/flash-list';
import { AccessibilityInfo, Animated, AppState, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useActiveLearnerId, useChapters, useChapterStart, useMarkDone, useRecitation, useVerses, useVersesByPage, useDailyPortion } from '../../api/queries';
import { useKnownWords } from '../../api/vocab';
import { useKnownByHand } from './knownByHand';
import type { Verse } from '../../api/types';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { setVisibleVerseSource, usePlayRange } from '../../state/playRange';
import { markReaderMounted, useReaderPosition } from '../../state/readerPosition';
import { HIGHLIGHT_MS } from '../../theme/motion';
import { withAlpha } from '../../theme/contrast';
import { JariyaScheme, useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { GestureDetector } from 'react-native-gesture-handler';
import Reanimated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { usePinchTextSize } from './usePinchTextSize';
import { readingStyleColors, readingStyleIsDark, type TafsirReadingStyle } from '../../theme/readingStyles';
import { useKeepAwake } from 'expo-keep-awake';
import { useA11y } from '../../ui/a11y';
import { ErrorCard } from '../../ui/ErrorCard';
import { Icon } from '../../ui/icons';
import { ShimmerList } from '../../ui/Shimmer';
import { SESSION_BAR_HEIGHT, SessionBar, useSessionBarVisible } from '../session/SessionBar';
import { HEADER_HEIGHT, ReaderHeader } from './ReaderHeader';
import { PageReadButton } from './PageReadButton';
import { wantsPageTick } from '../portion/pageTick';
import { SurahHeader } from './SurahHeader';
import {
  changeReadingMode,
  clearCarriedPlace,
  setReadingPlaceSource,
  startingPlace,
  useModeSwitchHeight,
  useReadingMode,
  LOW_WINDOW,
} from './ReadingModeSwitch';
import { readerSurface, useReaderSettings } from './readerSettings';
import { useRootThread } from './rootThread';
import { ThreadHint } from './StudyNotes';
import { StudyStrip } from './StudyStrip';
import { useNowPlayingMeta } from './useNowPlayingMeta';
import { useStartingVerseHighlight } from './startingVerseHighlight';
import { ReaderHeaderSwift } from './swift/ReaderHeaderSwift';
import { HEADER_BAR_HEIGHT, HEADER_GAP } from './freeroam/FreeroamHeaderSwift';
import { MODE_CAPSULE_HEIGHT } from './swift/ReadingModeSwitchSwift';
import { readerSwiftUI } from '../../ui/swift/readerLook';
import { useAutoScroll } from './useAutoScroll';
import { useKeepPlace } from './useKeepPlace';
import { useTimedAutoScroll } from './freeroam/useTimedAutoScroll';
import { useCollapsingBar } from './useCollapsingBar';
import { useReadingTimer } from './useReadingTimer';
import { VerseTile, type DailyPortionMark } from './VerseTile';
import { MushafLine, MushafPageFooter, type MushafItem } from './MushafLines';
import { FreeroamReader } from './FreeroamReader';
import { MushafPager, type MushafPagerHandle } from './MushafPager';
import { HeaderCapsule } from './HeaderCapsule';
import { DOCK_ESTIMATE, ReaderShell, usePacedAutoScroll } from './ReaderShell';
import { pageText } from './text/page';
import { readerFooter } from './text/readerWords';
import type { AutoScrollSpeed } from './dock/types';
import { shellText } from './text/shell';
import { useMushafStyle } from './mushafStyles';
import { mushafEdition, type MushafEditionId } from './mushafEditions';
import { localDate } from '../../api/dates';
import { useGuestNudges } from '../guest/guestNudges';
import { inMvp } from '../mvp';
import { useContentDimensions } from '../../ui/primitives/contentWidth';
import { ScreenStatusBar } from '../../ui/ScreenStatusBar';

const PILL_HEIGHT = 56;
/** Height of the Freeroam bar before it has been measured: buttons, padding and the home indicator. */
/** Room under the text for the player (56), the toolbar (64), their gaps and the margin. */
/** Words in the Quran (about 77,430) shared over 30 juz. */
const WORDS_PER_JUZ = 2581;
const BOTTOM_CLEARANCE = 56 + 8 + 64 + 16 + 24;
const EMPTY_VERSES: readonly Verse[] = [];
const EMPTY_KEYS: string[] = [];
const EMPTY_LEMMAS: ReadonlySet<string> = new Set();

interface Props {
  chapter: number;
  /** Ayah number to open at (from a juz row or a bookmark). */
  initialVerse?: number;
  /** Printed page to open at (from the page map); wins over `initialVerse` in Mushaf layout. */
  initialPage?: number;
  /** The printed Mushaf `initialPage` is numbered in; absent means the Madani print. */
  initialPrint?: MushafEditionId;
}

type ReaderListItem = Verse | MushafItem;
const readerItemKey = (item: ReaderListItem) => ('type' in item ? item.key : item.verseKey);

/**
 * Bucket word-by-word verses by word count so FlashList recycles comparable-height cards
 * together and maintains accurate per-tier height estimates without layout jumps.
 */
function readerItemType(item: ReaderListItem): string {
  if ('type' in item) return item.type;
  const wordCount = item.words.length;
  if (wordCount <= 7) return 'verse-xs';
  if (wordCount <= 15) return 'verse-sm';
  if (wordCount <= 28) return 'verse-md';
  if (wordCount <= 52) return 'verse-lg';
  return 'verse-xl';
}
/**
 * An ayah counts as on screen once a fifth of it shows, so a sliver left under the floating
 * header is not "the first ayah" for bookmarks, the saved place or the pill's Play. A fifth
 * (not half) keeps a tall ayah counted; one taller than five screens reports nothing, and
 * the last ayah seen then stands.
 */
const VIEWABILITY = { itemVisiblePercentThreshold: 20 };

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/read');
}

/** Room for the bar's drop shadow, so the slide carries that off the screen too. */
const HEADER_SHADOW = 48;

/**
 * The reader. On Study, a reading style with its own page colour (Paper, High contrast, Night)
 * also sets light or dark for the whole reader, so the header, dock, surah card and chips
 * match the page instead of the app's appearance.
 */
export function ReaderScreen(props: Props) {
  const surface = useReaderSettings(readerSurface);
  const readerStyle = useReaderSettings((s) => s.readerStyle);
  const forced = surface === 'study' ? readingStyleIsDark(readerStyle) : null;
  return (
    <JariyaScheme dark={forced}>
      <ReaderScreenBody {...props} />
    </JariyaScheme>
  );
}

function ReaderScreenBody({ chapter, initialVerse, initialPage, initialPrint }: Props) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useContentDimensions();
  const isLandscape = windowWidth > windowHeight;
  // Snapshot per orientation, while still picking up async SafeAreaProvider updates when insets grow.
  const [stableInsets, setStableInsets] = useState(() => ({
    top: insets.top,
    bottom: insets.bottom,
    isLandscape,
  }));
  if (
    stableInsets.isLandscape !== isLandscape ||
    insets.top > stableInsets.top ||
    insets.bottom > stableInsets.bottom
  ) {
    setStableInsets({ top: insets.top, bottom: insets.bottom, isLandscape });
  }
  const { reduceMotion } = useA11y();
  const [screenReaderEnabled, setScreenReaderEnabled] = useState(true);
  // `null` follows the layout default: the Mushaf opens as a printed page with the chrome put away.
  const [chromeOverride, setChromeOverride] = useState<boolean | null>(null);
  // The printed page's current number, driven by the pager so the overlay shows where you are.
  const [mushafPage, setMushafPage] = useState(initialPage ?? 1);
  // Changing mode keeps the ayah that was on screen: it stands in for the route's starting place.
  const carried = useReadingMode((s) => s.carried);
  const start = useMemo(
    () => startingPlace(carried, chapter, initialVerse, initialPage),
    [carried, chapter, initialVerse, initialPage],
  );
  useEffect(() => clearCarriedPlace, []);
  const modeSwitchHeight = useModeSwitchHeight();
  const pagerRef = useRef<MushafPagerHandle>(null);
  const [headerMotion] = useState(() => new Animated.Value(0));
  const [toolbarMotion] = useState(() => new Animated.Value(0));
  const fontScale = useReaderSettings((s) => s.fontScale);
  const setFontScale = useReaderSettings((s) => s.setFontScale);
  // Word by word: pinch to size the text, to any percent.
  const pinch = usePinchTextSize(fontScale, setFontScale);
  const script = useReaderSettings((s) => s.script);
  const showKnownWords = useReaderSettings((s) => s.showKnownWords);
  const tajweed = useReaderSettings((s) => s.tajweed);
  const translationId = useReaderSettings((s) => s.translationId);
  const reciterId = useReaderSettings((s) => s.reciterId);
  const reciterKind = useReaderSettings((s) => s.reciterKind);
  const reciterSource = useReaderSettings((s) => s.reciterSource);
  const readerStyle = useReaderSettings((s) => s.readerStyle);
  const keepScreenOn = useReaderSettings((s) => s.keepScreenOn);
  const layout = useReaderSettings((s) => s.layout);
  // Mushaf has two motions; only the paged one uses the pager below.
  const surface = useReaderSettings(readerSurface);
  // Chrome is visible by default in every layout. The reader's Back/Close, map, search,
  // bookmark and settings buttons must be reachable the moment the screen opens — a fully
  // hidden-by-default Mushaf left no tappable controls at all. Tapping the page still hides
  // it for immersive reading (see toggleChrome), but that is now an explicit user choice.
  const chromeHidden = chromeOverride ?? false;
  // The recitation starting tucks the top bar away by itself, so nothing sits over the text while it
  // plays. It is kept apart from `chromeHidden` because the Mushaf's page controls must stay up.
  const [playTucked, setPlayTucked] = useState(false);
  // The Learner has moved the Study list by hand: tips on a short screen wait for this.
  const [scrolled, setScrolled] = useState(false);
  const headerHidden = chromeHidden || playTucked;
  // The scrolling Mushaf tucks its own header (recitation, reading on down); the dock follows it.
  const [scrollTucked, setScrollTucked] = useState(false);
  // The dock's pill asks the scrolling Mushaf to open its header and dock again.
  const [scrollReveal, setScrollReveal] = useState(0);
  // The bar slides up by its whole height: a blurred bar keeps showing through a fade alone, so a
  // shorter slide leaves its lower edge (the mode switch) on screen.
  const [headerMeasured, setHeaderMeasured] = useState(0);
  // Once it has slid away the bar is taken off the screen altogether: system glass ignores a
  // fade on the view around it, so a merely transparent bar can leave its glass showing.
  const [headerGone, setHeaderGone] = useState(false);
  const highlightStyle = useReaderSettings((s) => s.highlightStyle);
  const readerColors = readingStyleColors(readerStyle, j);
  const mushafStyle = useMushafStyle(useReaderSettings((s) => s.mushafStyle));
  const isMushafMode = surface === 'pages';
  // The page-fetch query is already cached by the pager; reading it here gives the header its
  // "Page N, Juz' N" subtitle without a second request.
  const { data: pageVerses } = useVersesByPage(isMushafMode ? mushafPage : 0, translationId, mushafEdition(script));
  const mushafJuz = pageVerses?.[0]?.juzNumber ?? 0;
  const pageAyahs = pageVerses?.filter((v) => v.verseKey.startsWith(`${chapter}:`));
  const mushafSubtitle =
    isMushafMode && mushafJuz > 0
      ? shellText.pageLine(mushafPage, mushafJuz, pageAyahs?.[0]?.verseNumber, pageAyahs?.[pageAyahs.length - 1]?.verseNumber)
      : undefined;

  const { data: chapters, error: chaptersError, refetch: refetchChapters } = useChapters();
  const meta = chapters?.find((c) => c.id === chapter);
  // Without the chapter list, fall back to a plain title and the usual basmala rule.
  const noMeta = !meta && !!chaptersError;
  const showBismillah = meta ? meta.bismillahPre : noMeta && chapter !== 1 && chapter !== 9;
  const verses = useVerses(chapter, translationId);
  // Study shows a long surah's first ayat while the rest load, when the place it opens at is there.
  const chapterStart = useChapterStart(chapter, translationId);
  const [playingAtOpen] = useState(() => usePlayer.getState().verseKey);
  const whole = verses.data !== undefined;
  const studyVerses = verses.data ?? (chapterStart && startCovers(chapterStart, start.verse, playingAtOpen) ? chapterStart : undefined);
  // The same list Play uses (usePlayAction): a whole-surah or other-source reciter has its own.
  const { data: recitation, error: recitationError, refetch: refetchRecitation } = useRecitation(reciterId, chapter, reciterKind, reciterSource);
  const { error: versesError, refetch: refetchVerses } = verses;
  // One card, one Retry: whatever failed on the way in is asked for again together.
  const retryAll = useCallback(() => {
    if (versesError) void refetchVerses();
    if (recitationError) void refetchRecitation();
    if (chaptersError) void refetchChapters();
  }, [versesError, refetchVerses, recitationError, refetchRecitation, chaptersError, refetchChapters]);
  // The scrolling Mushaf looks after its own loading; the other two say when their ayat have come.
  const ayatShown = surface === 'study' ? studyVerses !== undefined : surface === 'pages' ? pageVerses !== undefined : true;
  const nowPlayingMeta = useNowPlayingMeta(chapter);
  const learnerId = useActiveLearnerId();
  const knownWords = useKnownWords(learnerId, chapter);
  const knownByHand = useKnownByHand((s) => s.lemmas);
  // Known from practice plus the words the reader marked by hand in the word sheet.
  const knownLemmasKey = useMemo(
    () => [...new Set([...(knownWords.data?.lemmas ?? []), ...knownByHand])].join(','),
    [knownWords.data, knownByHand],
  );
  const knownLemmas = useMemo(
    () => (showKnownWords && knownLemmasKey ? new Set(knownLemmasKey.split(',')) : EMPTY_LEMMAS),
    [showKnownWords, knownLemmasKey],
  );
  const portionState = useDailyPortion(learnerId).data;
  const portion = portionState?.portion ?? null;
  const pageTickOn = wantsPageTick(portionState);
  // The continuous Mushaf reports the page at the top of the screen; its ayat come from the same
  // cached page query the pager uses, and are only asked for when "Mark this page read" can show.
  // Null until the reader says where it is: guessing a page (the reader may open on another) could
  // offer, and tick, the wrong one.
  const [scrollPage, setScrollPage] = useState<number | null>(null);
  const [scrollSurface, setScrollSurface] = useState(surface);
  if (scrollSurface !== surface) {
    setScrollSurface(surface);
    setScrollPage(null);
  }
  const onScrollPosition = useCallback((p: { page: number }) => setScrollPage(p.page), []);
  const scrollPageVerses = useVersesByPage(
    surface === 'scroll' && pageTickOn ? (scrollPage ?? 0) : 0,
    translationId,
    mushafEdition(script),
  ).data;
  const pageTickKeys = useMemo(
    () => (!pageTickOn ? EMPTY_KEYS : (isMushafMode ? pageVerses : surface === 'scroll' ? scrollPageVerses : undefined)?.map((v) => v.verseKey) ?? EMPTY_KEYS),
    [pageTickOn, isMushafMode, surface, pageVerses, scrollPageVerses],
  );
  // Study list: the last ayah of each printed page (in this surah) carries that page's button.
  const pageEnds = useMemo(() => {
    if (!pageTickOn || surface !== 'study' || !studyVerses) return new Map<string, string[]>();
    return pageEndRuns(studyVerses, whole);
  }, [pageTickOn, surface, studyVerses, whole]);
  const { mutate: markDone } = useMarkDone(learnerId);
  // Foreground time in the reader feeds the "time read" stat.
  useReadingTimer(learnerId);
  const onMarkDone = useCallback(
    (key: string) => {
      markDone(key);
      void haptics.tick();
    },
    [markDone],
  );
  const onPlayAyah = useCallback(
    (verseKey: string) => {
      if (playOrToggleAyah(chapter, recitation, verseKey, { meta: nowPlayingMeta })) void haptics.tick();
    },
    [chapter, recitation, nowPlayingMeta],
  );

  // While this reader is open it saves its own place; the player follows the recitation only after.
  useEffect(() => markReaderMounted(chapter), [chapter]);
  // A root thread belongs to one reading mode and one visit: changing mode or closing puts it out.
  useEffect(() => {
    useRootThread.getState().clear();
    return () => useRootThread.getState().clear();
  }, [layout]);
  // Days spent reading decide when a guest is first invited to make an account (on Today, not here).
  useEffect(() => {
    useGuestNudges.getState().noteReadingDay(localDate());
  }, []);
  // The sheet's Play choice belongs to this chapter; opening another surah drops it.
  useEffect(() => usePlayRange.getState().enterChapter(chapter), [chapter]);

  // Keep a bookmarked ayah (`?verse=`) in the stored path rather than overwrite it.
  useEffect(() => {
    useReaderPosition.getState().set(`/reader/${chapter}${initialVerse ? `?verse=${initialVerse}` : ''}`);
  }, [chapter, initialVerse]);

  // During a guided session a bar sits under the header, so the text starts below both.
  const sessionBar = useSessionBarVisible('read');
  // The settled inset, not the live one: hiding the status bar shrinks the live inset (iPad), which
  // would shift the text and resize the bar in the middle of its slide.
  const headerBottom = stableInsets.top + HEADER_HEIGHT + modeSwitchHeight + (sessionBar ? SESSION_BAR_HEIGHT : 0);
  // Printed page frame clears the 2-line top header bar (surah name + "Page N, Juz' N") so
  // the top bar never overlaps the page's Juz'/Surah strip or top ayahs.
  const headerInsets = useMemo(() => ({ ...insets, top: stableInsets.top }), [insets, stableInsets.top]);
  // Where the hints that belong to the header sit. The scrolling Mushaf has its own header, a little taller.
  const hintTop =
    surface === 'scroll'
      ? stableInsets.top + (readerSwiftUI() ? 6 + HEADER_BAR_HEIGHT + HEADER_GAP + MODE_CAPSULE_HEIGHT + 8 : 64 + modeSwitchHeight)
      : headerBottom;
  const headerSlide = Math.max(headerMeasured, stableInsets.top + HEADER_HEIGHT + modeSwitchHeight) + HEADER_SHADOW;
  // On a phone held sideways the page scrolls under the controls: this is the room it keeps for them
  // at its top and foot, so its first and last lines can always be brought clear.
  const sideways = isSidewaysPhone(windowWidth, windowHeight);
  const mushafTop = headerBottom + (sideways ? 8 : 16);
  const mushafBottom = stableInsets.bottom + (sideways
    ? DOCK_BOTTOM_GAP + DOCK_ESTIMATE
    : uprightPageBottom({ rail: readerHasRail(windowWidth, windowHeight), footerClear: pageTickOn }));
  // Upright, "Mark this page read" stands in the page's footer strip, never over its lines.
  const tickInStrip = surface === 'pages' && !sideways;
  const dockBottom = stableInsets.bottom + DOCK_BOTTOM_GAP;
  const keys = useMemo(() => studyVerses?.map((v) => v.verseKey), [studyVerses]);
  // The text is read in the band between the header and the bottom controls; it follows the
  // recitation inside that band (open controls: player 56 + gap 8 + toolbar 64 + margin 16).
  const bottomInset = insets.bottom + 16 + 56 + 8 + 64;
  // In Mushaf mode `MushafPager` groups each printed page on demand via `useVersesByPage`, so we
  // never waste JS thread work grouping an entire 286-verse surah on mount.
  const itemIndexByVerse = useMemo(() => {
    const indices = new Map<string, number>();
    if (layout !== 'mushaf') {
      (keys ?? []).forEach((key, index) => indices.set(key, index));
    }
    return indices;
  }, [layout, keys]);
  const indexForKey = useCallback((key: string) => itemIndexByVerse.get(key) ?? -1, [itemIndexByVerse]);
  // Open at the requested ayah. The list mounts only once the verses are in, so this is right
  // on its first render and the list never shows ayah 1 first.
  const initialIndex = useMemo(() => {
    if (!start.verse || !studyVerses) return -1;
    return studyVerses.findIndex((v) => v.verseNumber === start.verse);
  }, [start.verse, studyVerses]);
  const follow = useAutoScroll<ReaderListItem>(chapter, keys, headerBottom, bottomInset, indexForKey, initialIndex);
  const { list, onScrollBeginDrag: followPause, onScroll: followScroll } = follow;
  // Auto Scroll in the list: the same steady pace as Free roam. A juz is measured in words here
  // (about 2,580), so the minutes-per-juz figure is close but not exact.
  const scrollOffset = useRef(0);
  const [contentHeight, setContentHeight] = useState(0);
  const chapterWords = useMemo(
    () => (studyVerses ?? []).reduce((n, v) => n + v.words.filter((w) => w.charType !== 'end').length, 0),
    [studyVerses],
  );
  const autoScroll = useTimedAutoScroll(list as never, {
    pxPerJuz: contentHeight > 0 && chapterWords > 0 ? (contentHeight * WORDS_PER_JUZ) / chapterWords : 24000,
    offsetRef: scrollOffset,
    remainingPx: 0,
    reduceMotion,
  });
  const { running: autoRunning, stop: autoStop, noteUserDrag: autoDrag } = autoScroll;
  // Turning the phone lays every ayah out again: bring back the one that was at the top.
  const keepPlace = useKeepPlace<ReaderListItem>({
    listRef: list,
    keys,
    width: windowWidth,
    top: headerBottom + 8,
    openedAt: initialIndex > 0 && keys ? keys[initialIndex] : null,
    active: layout === 'wordByWord',
    // Auto Scroll carries on from the new offset, not from the one it was counting.
    onMove: autoDrag,
  });
  // The "Aa Page" panel's auto-scroll speed; Study's list and the scrolling Mushaf each pace their own scroll by it.
  const [autoSpeed, setAutoSpeed] = useState<AutoScrollSpeed>('off');
  usePacedAutoScroll(autoScroll, surface === 'study' ? autoSpeed : 'off', () => setAutoSpeed('off'));
  // The ayah in view on the scrolling Mushaf, as it last reported.
  const scrollPlace = useRef<number | null>(null);
  // The controls fold away while the recitation plays and while the reader scrolls the text down,
  // and return on pause, on the way up, and on a tap.
  const playing = usePlayer((s) => s.chapter === chapter && s.playing);
  // A tapped word interrupts the recitation for a second; the bars stay as they are through it.
  const reciting = usePlayer((s) => s.chapter === chapter && (s.playing || s.interlude));
  const playingVerseKey = usePlayer((s) => (s.chapter === chapter && s.playing ? s.verseKey : null));
  const anyPlayback = usePlayer((s) => s.playing);
  const revealChrome = useCallback(() => {
    setChromeOverride(false);
    setPlayTucked(false);
  }, []);
  // Playback starting or stopping sets the top bar once; a tap or a scroll then overrides it.
  const [wasReciting, setWasReciting] = useState(reciting);
  if (wasReciting !== reciting) {
    setWasReciting(reciting);
    setPlayTucked(reciting && !screenReaderEnabled);
  }
  const bar = useCollapsingBar(reciting || isMushafMode, revealChrome);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isScreenReaderEnabled().then((enabled) => {
      if (alive) {
        setScreenReaderEnabled(enabled);
        if (enabled) revealChrome();
      }
    });
    const subscription = AccessibilityInfo.addEventListener('screenReaderChanged', (enabled) => {
      setScreenReaderEnabled(enabled);
      if (enabled) revealChrome();
    });
    return () => {
      alive = false;
      subscription.remove();
    };
  }, [revealChrome]);
  useEffect(() => {
    const toValue = headerHidden ? 1 : 0;
    if (reduceMotion) {
      headerMotion.setValue(toValue);
      toolbarMotion.setValue(toValue);
      return;
    }
    // Leaving is quick and gathers speed; coming back is a little longer and settles gently.
    const motion = headerHidden
      ? { duration: 240, easing: Easing.bezier(0.4, 0, 0.9, 0.4) }
      : { duration: 320, easing: Easing.bezier(0.16, 1, 0.3, 1) };
    const animations = [
      Animated.timing(headerMotion, { toValue, ...motion, useNativeDriver: true }),
      Animated.timing(toolbarMotion, { toValue, ...motion, useNativeDriver: true }),
    ];
    Animated.parallel(animations).start(({ finished }) => {
      // Cleared again once the bar is back, so the next hide slides before it is removed.
      setHeaderGone(finished && headerHidden);
    });
    return () => animations.forEach((animation) => animation.stop());
  }, [headerHidden, reduceMotion, headerMotion, toolbarMotion]);
  // False while another screen (tafsir, the surah map, settings) is pushed over the Reader.
  const [focused, setFocused] = useState(true);
  useFocusEffect(useCallback(() => {
    setChromeOverride(null);
    setFocused(true);
    return () => {
      setChromeOverride(null);
      setFocused(false);
    };
  }, []));
  const { onScrollBeginDrag: barBeginDrag, onScroll: barScroll } = bar;
  const onScrollBeginDrag = useCallback(() => {
    followPause();
    barBeginDrag();
    autoDrag();
    setScrolled(true);
    if (!screenReaderEnabled) setChromeOverride(true);
  }, [followPause, barBeginDrag, autoDrag, screenReaderEnabled]);
  // Scrolling back up (or reaching the top) brings the bars back.
  const barCollapsed = bar.collapsed;
  const [prevBarCollapsed, setPrevBarCollapsed] = useState(barCollapsed);
  if (barCollapsed !== prevBarCollapsed) {
    setPrevBarCollapsed(barCollapsed);
    if (!barCollapsed) revealChrome();
  }
  const { onScrollEndDrag: followEndDrag, onMomentumScrollEnd: followMomentumEnd } = follow;
  const { onScrollEndDrag: barEndDrag, onMomentumScrollEnd: barMomentumEnd } = bar;
  const onScrollEndDrag = useCallback(
    (e: Parameters<typeof barEndDrag>[0]) => {
      followEndDrag();
      barEndDrag(e);
    },
    [followEndDrag, barEndDrag],
  );
  const onMomentumScrollEnd = useCallback(() => {
    followMomentumEnd();
    barMomentumEnd();
  }, [followMomentumEnd, barMomentumEnd]);
  const onScroll = useCallback<NonNullable<ComponentProps<typeof FlashList<Verse>>['onScroll']>>(
    (e) => {
      followScroll(e);
      barScroll(e);
      keepPlace(e);
      const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
      scrollOffset.current = contentOffset?.y ?? 0;
      const total = contentSize?.height ?? 0;
      if (total <= 0) return;
      // The list measures ayahs as they scroll in, so the total drifts; only a real change is worth a render.
      setContentHeight((previous) => (Math.abs(total - previous) > total * 0.02 ? total : previous));
      // The end of the surah ends Auto Scroll.
      if (autoRunning && scrollOffset.current + (layoutMeasurement?.height ?? 0) >= total - 2) autoStop();
    },
    [followScroll, barScroll, keepPlace, autoRunning, autoStop],
  );
  // The recitation moves the text itself, and the other layouts have no list to move.
  useEffect(() => {
    if (autoRunning && (anyPlayback || layout !== 'wordByWord')) autoStop();
  }, [autoRunning, anyPlayback, layout, autoStop]);

  const startingVerseKey = surface === 'pages' && start.verse && initialIndex >= 0
    ? `${chapter}:${start.verse}`
    : null;
  const highlightedStartingVerseKey = useStartingVerseHighlight(startingVerseKey);

  const firstVisible = useRef<number | null>(null);
  // The ayahs in view are kept off-render: only whether the playing ayah has left the screen is
  // state, so scrolling does not re-render the whole reader (header and dock) for every new ayah.
  const visibleVerseKeys = useRef<string[]>([]);
  const playingKeyRef = useRef(playingVerseKey);
  const [playingOffscreen, setPlayingOffscreen] = useState(false);
  useEffect(() => {
    playingKeyRef.current = playingVerseKey;
    const keys = visibleVerseKeys.current;
    setPlayingOffscreen(playingVerseKey !== null && keys.length > 0 && !keys.includes(playingVerseKey));
  }, [playingVerseKey]);
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: { item: ReaderListItem }[] }) => {
    // Nothing over the threshold (inside a very tall ayah): keep the last ayah seen.
    const first = viewableItems.find(({ item }) => !('type' in item) || item.type === 'line')?.item;
    if (first) firstVisible.current = 'type' in first ? (first.type === 'line' ? first.firstVerseNumber : firstVisible.current) : first.verseNumber;
    const keysInView = viewableItems
      .map(({ item }) => ('type' in item ? null : item.verseKey))
      .filter((k): k is string => k !== null);
    visibleVerseKeys.current = keysInView;
    const key = playingKeyRef.current;
    setPlayingOffscreen(key !== null && keysInView.length > 0 && !keysInView.includes(key));
  }, []);
  const showReturnToPlaying = layout !== 'mushaf'
    && playing
    && playingVerseKey !== null
    && playingOffscreen;
  // Before the list reports (its first 250 ms), the ayah the reader opened at stands in.
  const visibleVerse = useCallback(() => firstVisible.current ?? start.verse ?? null, [start.verse]);
  const mushafVisibleVerse = useCallback(
    () => pageVerses?.find((v) => v.verseKey.startsWith(`${chapter}:`))?.verseNumber ?? start.verse ?? null,
    [pageVerses, chapter, start.verse],
  );

  // The mode switch asks which ayah is on screen through this; Free roam answers for itself.
  useEffect(() => {
    if (surface === 'scroll') return undefined;
    // Away from the Study list its last report is stale: the carried ayah stands in until it reports again.
    if (layout !== 'wordByWord') firstVisible.current = null;
    // While the page still holds the ayah the reader came in on, that ayah is the place, not the page's first.
    const came = start.verse;
    const pageHoldsIt = came != null && !!pageVerses?.some((v) => v.verseKey === `${chapter}:${came}`);
    const read = surface !== 'pages' ? visibleVerse : pageHoldsIt ? () => came : mushafVisibleVerse;
    setReadingPlaceSource(() => {
      const verse = read();
      return verse ? { chapter, verse } : null;
    });
    return () => setReadingPlaceSource(null);
  }, [layout, surface, chapter, visibleVerse, mushafVisibleVerse, pageVerses, start.verse]);

  // The playback sheet asks which ayah is on screen through this.
  useEffect(() => {
    setVisibleVerseSource(visibleVerse);
    return () => setVisibleVerseSource(null);
  }, [visibleVerse]);

  // Each surface answers "where is the reader" its own way: the Study list, the Mushaf page, the scroll.
  const placeVerse = useRef(visibleVerse);
  useEffect(() => {
    placeVerse.current = surface === 'pages' ? mushafVisibleVerse : surface === 'scroll' ? () => scrollPlace.current ?? start.verse ?? null : visibleVerse;
  }, [surface, visibleVerse, mushafVisibleVerse, start.verse]);

  // Remember where the reader stopped (playing ayah, else first on screen). The
  // recitation keeps going after close; the now-playing pill controls it.
  useEffect(() => {
    const save = () => {
      // Null means sign-out cleared it; never bring a previous user's place back.
      if (useReaderPosition.getState().lastReaderPath === null) return;
      const { chapter: playingChapter, verseKey } = usePlayer.getState();
      const playingVerse = playingChapter === chapter && verseKey ? Number(verseKey.split(':')[1]) : null;
      const verse = playingVerse ?? placeVerse.current();
      useReaderPosition.getState().set(`/reader/${chapter}${verse ? `?verse=${verse}` : ''}`);
    };
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') save();
    });
    return () => {
      sub.remove();
      save();
    };
  }, [chapter, initialVerse]);

  // The ayah reciting in this surah, else the one at the top of the screen (or on the current Mushaf page).
  const openTafsir = useCallback(() => {
    const { chapter: playingChapter, verseKey } = usePlayer.getState();
    if (playingChapter === chapter && verseKey) {
      router.push(`/reader/tafsir?key=${verseKey}` as never);
      return;
    }
    if (isMushafMode) {
      const mushafKey = pageVerses?.find((v) => v.verseKey.startsWith(`${chapter}:`))?.verseKey
        ?? pageVerses?.[0]?.verseKey
        ?? `${chapter}:${mushafVisibleVerse() ?? 1}`;
      router.push(`/reader/tafsir?key=${mushafKey}` as never);
      return;
    }
    const key = `${chapter}:${visibleVerse() ?? 1}`;
    router.push(`/reader/tafsir?key=${key}` as never);
  }, [chapter, isMushafMode, pageVerses, mushafVisibleVerse, visibleVerse]);

  const portionKeysJoined = useMemo(() => (portion?.keys ?? []).join(','), [portion?.keys]);
  const portionDoneJoined = useMemo(() => (portion?.done ?? []).join(','), [portion?.done]);
  const portionKeysSet = useMemo(
    () => (portionKeysJoined ? new Set(portionKeysJoined.split(',')) : EMPTY_LEMMAS),
    [portionKeysJoined],
  );
  const portionDoneSet = useMemo(
    () => (portionDoneJoined ? new Set(portionDoneJoined.split(',')) : EMPTY_LEMMAS),
    [portionDoneJoined],
  );
  const inChapter = useMemo(
    () => (portion?.keys ?? []).filter((k) => k.startsWith(`${chapter}:`)),
    [portion?.keys, chapter],
  );
  const dailyPortionMark = useCallback(
    (key: string): DailyPortionMark =>
      !portionKeysSet.has(key) ? 'none' : portionDoneSet.has(key) ? 'done' : 'todo',
    [portionKeysSet, portionDoneSet],
  );

  // SwiftUI chrome on iOS (Reader spec §3); the React Native chrome everywhere else.
  const swift = readerSwiftUI();
  const Header = swift ? ReaderHeaderSwift : ReaderHeader;

  const fadeMs = reduceMotion ? 0 : HIGHLIGHT_MS;
  const renderItem = useCallback<ListRenderItem<ReaderListItem>>(
    ({ item }) => (
      'type' in item
        ? item.type === 'line'
          ? (
            <>
              {surface === 'pages' && item.firstVerseNumber === 1 && (
                <SurahHeader
                  chapter={meta}
                  chapterId={chapter}
                  showBismillah={!!showBismillah}
                  fontScale={fontScale}
                  script={script}
                  textColor={readerStyle === 'classic' ? undefined : readerColors.text}
                  readingMode
                />
              )}
              <MushafLine
                item={item}
                fontScale={fontScale}
                script={script}
                tajweed={tajweed}
                readerStyle={readerStyle}
                highlightStyle={highlightStyle}
                fadeMs={fadeMs}
                startingVerseKey={highlightedStartingVerseKey}
              />
            </>
          )
          : (() => {
              const first = studyVerses?.find((v) => v.pageNumber === item.pageNumber);
              return <MushafPageFooter pageNumber={item.pageNumber} juz={first?.juzNumber} hizb={first?.hizbNumber} />;
            })()
        : (
          <>
            <VerseTile
              verse={item}
              dailyPortion={dailyPortionMark(item.verseKey)}
              fadeMs={fadeMs}
              onMarkDone={onMarkDone}
              onPlayAyah={onPlayAyah}
              learnerId={learnerId}
              knownLemmas={knownLemmas}
            />
            {item.verseNumber === 1 && <ThreadHint color={readerStyle === 'classic' ? undefined : withAlpha(readerColors.text, 0.72)} />}
            {pageEnds.has(item.verseKey) && (
              <PageReadButton inline pageKeys={pageEnds.get(item.verseKey)!} learnerId={learnerId} />
            )}
          </>
        )
    ),
    [meta, chapter, showBismillah, fontScale, script, readerStyle, readerColors.text, tajweed, highlightStyle, dailyPortionMark, fadeMs, highlightedStartingVerseKey, onMarkDone, onPlayAyah, learnerId, knownLemmas, studyVerses, surface, pageEnds],
  );

  const surahHeader = useMemo(
    () => (
      <StudyStrip
        chapter={meta}
        chapterId={chapter}
        showBismillah={!!showBismillah}
        fontScale={fontScale}
        script={script}
        textColor={readerStyle === 'classic' ? undefined : readerColors.text}
        stowed={windowHeight < LOW_WINDOW}
      />
    ),
    [meta, chapter, showBismillah, fontScale, script, readerStyle, readerColors.text, windowHeight],
  );
  const prevChapterMeta = chapter > 1 ? chapters?.find((c) => c.id === chapter - 1) : undefined;
  const nextChapterMeta = chapter < 114 ? chapters?.find((c) => c.id === chapter + 1) : undefined;
  const surahFooter = useMemo(() => {
    const border = readerStyle === 'classic' ? j.outline : withAlpha(readerColors.text, 0.16);
    const labelColor = readerStyle === 'classic' ? j.ink : readerColors.text;
    const subColor = readerStyle === 'classic' ? j.soft : withAlpha(readerColors.text, 0.72);
    return (
      <View style={styles.surahFooter}>
        <Text style={[styles.surahFooterCaption, { color: subColor }]}>
          {copy.surahEndOf(meta?.nameSimple ?? copy.surahNumber(chapter))}
        </Text>
        <View style={styles.surahFooterButtons}>
          {chapter > 1 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.surahPreviousNamed(prevChapterMeta?.nameSimple ?? copy.surahNumber(chapter - 1))}
              onPress={() => {
                void haptics.select();
                router.replace(`/reader/${chapter - 1}` as never);
              }}
              style={[styles.surahNavBtn, { borderColor: border }]}
            >
              <Icon name="back" color={labelColor} size={14} />
              <Text numberOfLines={1} style={[styles.surahNavBtnText, { color: labelColor }]}>
                {prevChapterMeta?.nameSimple ?? copy.surahNumber(chapter - 1)}
              </Text>
            </Pressable>
          )}
          {chapter < 114 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.surahNextNamed(nextChapterMeta?.nameSimple ?? copy.surahNumber(chapter + 1))}
              onPress={() => {
                void haptics.select();
                router.replace(`/reader/${chapter + 1}` as never);
              }}
              style={[styles.surahNavBtn, styles.surahNavBtnPrimary, { backgroundColor: j.buttonFill, borderColor: j.buttonFill }]}
            >
              <Text numberOfLines={1} style={[styles.surahNavBtnText, { color: j.buttonInk }]}>
                {copy.surahNextShort(nextChapterMeta?.nameSimple ?? copy.surahNumber(chapter + 1))}
              </Text>
              <Icon name="chevron" color={j.buttonInk} size={14} />
            </Pressable>
          )}
        </View>
      </View>
    );
  }, [chapter, meta, prevChapterMeta, nextChapterMeta, readerStyle, readerColors.text, j.outline, j.ink, j.soft, j.buttonFill, j.buttonInk]);

  const toggleChrome = useCallback(() => {
    // A top bar tucked by the recitation comes back on the first tap, with everything else.
    if (playTucked) return revealChrome();
    setChromeOverride((hidden) => !(hidden ?? false));
  }, [playTucked, revealChrome]);
  // The Mushaf page keeps the SAME geometry whether the chrome is shown or hidden — only the
  // chrome fades. This is what keeps every page static when the widget disappears. On a phone held
  // sideways the layout is the same too, but the pager scrolls the page's top up to the safe edge.
  const top = isMushafMode ? mushafTop : headerBottom + 8;
  // In Mushaf / Freeroam mode, mount the pager IMMEDIATELY as soon as we know which printed page to open
  // (from `initialPage` or the cached chapter `firstPage`) — never block on fetching all 286
  // verses of a long surah before rendering page 1!
  // The opening page comes from the bundled page tables, so the Mushaf never waits on the
  // surah's verses (they arrive later and only feed recitation following).
  const canMountMushafImmediately = isMushafMode;
  let body;
  if (surface === 'scroll') {
    // Page-driven: the continuous scroll never waits on (or fails with) the per-surah fetch.
    body = (
      <FreeroamReader
        chapter={chapter}
        initialVerse={start.verse}
        initialPage={start.page}
        initialPrint={initialPrint}
        script={script}
        tajweed={tajweed}
        fontScale={fontScale}
        readerStyle={readerStyle}
        highlightStyle={highlightStyle}
        startingVerseKey={highlightedStartingVerseKey}
        bottom={insets.bottom + DOCK_ESTIMATE + 24}
        onVerseInView={(c, v) => {
          scrollPlace.current = c === chapter ? v : null;
        }}
        autoScrollSpeed={autoSpeed}
        onAutoScrollStopped={() => setAutoSpeed('off')}
        onChromeTucked={setScrollTucked}
        revealRequest={scrollReveal}
        onPositionChange={pageTickOn ? onScrollPosition : undefined}
        onClose={close}
        onOpenMap={() => router.push('/reader/map')}
        onSearch={inMvp('search') ? () => router.navigate('/search') : undefined}
        onSwitchLayout={() => {
          void haptics.select();
          changeReadingMode('wordByWord');
        }}
      />
    );
  } else if (canMountMushafImmediately) {
    body = (
      <MushafPager
        ref={pagerRef}
        chapter={chapter}
        meta={meta}
        verses={verses.data ?? EMPTY_VERSES}
        onPageChange={setMushafPage}
        // A swipe by hand brings back a top bar and dock the recitation tucked away.
        onSwipeStart={playTucked ? revealChrome : undefined}
        initialVerse={start.verse}
        initialPage={start.page}
        initialPrint={initialPrint}
        fontScale={fontScale}
        script={script}
        tajweed={tajweed}
        readerStyle={readerStyle}
        highlightStyle={highlightStyle}
        fadeMs={fadeMs}
        showBismillah={!!showBismillah}
        startingVerseKey={highlightedStartingVerseKey}
        translationId={translationId}
        top={top}
        bottom={mushafBottom}
        chromeHidden={headerHidden}
        safeTop={stableInsets.top}
        safeBottom={stableInsets.bottom}
      />
    );
  } else if (verses.error && !studyVerses) {
    body = (
      <View style={{ paddingTop: top }}>
        <AyatFailed error={verses.error} onRetry={retryAll} />
      </View>
    );
  } else if (!studyVerses) {
    body = (
      <View style={[styles.loading, { paddingTop: top }]}>
        <ShimmerList rows={6} rowHeight={120} gap={16} />
      </View>
    );
  } else {
    const wordList = (
      <FlashList
        ref={list}
        testID="reader-list"
        data={studyVerses as ReaderListItem[]}
        extraData={renderItem}
        keyExtractor={readerItemKey}
        getItemType={readerItemType}
        renderItem={renderItem}
        initialScrollIndex={initialIndex > 0 ? initialIndex : undefined}
        // FlashList puts the item at the top and adds viewOffset: negative clears the header.
        initialScrollIndexParams={{ viewOffset: -top }}
        maintainVisibleContentPosition={{ disabled: true }}
        onScrollBeginDrag={onScrollBeginDrag}
        onScrollEndDrag={onScrollEndDrag}
        onMomentumScrollEnd={onMomentumScrollEnd}
        onScroll={onScroll}
        scrollEventThrottle={16}
        drawDistance={750}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={VIEWABILITY}
        contentContainerStyle={{
          paddingTop: top,
          paddingBottom: insets.bottom + BOTTOM_CLEARANCE,
          ...(windowWidth >= 768 ? { paddingHorizontal: Math.max(0, Math.round((windowWidth - 720) / 2)) } : {}),
        }}
        ListHeaderComponent={surahHeader}
        ListFooterComponent={
          whole ? (
            surahFooter
          ) : verses.error && recitationError ? (
            // Both failed: ReaderShell's card, always in view, speaks for the two of them.
            null
          ) : verses.error ? (
            <View testID="study-more-failed" style={{ paddingTop: 16 }}>
              <ErrorCard error={verses.error} message={copy.errorVerses} onRetry={retryAll} />
            </View>
          ) : (
            <View testID="study-more-loading" style={{ paddingTop: 16 }}>
              <ShimmerList rows={3} rowHeight={120} gap={16} />
            </View>
          )
        }
      />
    );
    const preview = <Reanimated.View style={[styles.readerBody, pinch.previewStyle]}>{wordList}</Reanimated.View>;
    body = (
      <>
        {pinch.gesture ? <GestureDetector gesture={pinch.gesture}>{preview}</GestureDetector> : preview}
        {pinch.readout !== null && (
          <View pointerEvents="none" style={[styles.sizeReadoutWrap, { top: top + 8 }]}>
            <Reanimated.View
              entering={FadeIn.duration(140)}
              exiting={FadeOut.duration(260)}
              testID="reader-size-readout"
              style={[styles.sizeReadout, { backgroundColor: j.surface, borderColor: j.outline, shadowColor: j.ink }]}
            >
              <Text style={[styles.sizeReadoutText, { color: j.ink }]}>{`${Math.round(pinch.readout * 100)}%`}</Text>
            </Reanimated.View>
          </View>
        )}
      </>
    );
  }

  return (
    <View testID="reader-root" style={[styles.root, { backgroundColor: isMushafMode ? mushafStyle.page : readerBackground(readerStyle, j.bg, readerColors.background) }]}>
      {keepScreenOn && <KeepReaderScreenAwake />}
      <ScreenStatusBar
        hidden={headerHidden}
        style={isMushafMode ? (mushafStyle.isDark ? 'light' : 'dark') : j.dark ? 'light' : 'dark'}
        animated={!reduceMotion}
      />
      <Pressable
        testID="reader-page-background"
        accessible={false}
        disabled={!isMushafMode}
        onPress={isMushafMode ? toggleChrome : undefined}
        style={styles.readerBody}
      >
        {body}
      </Pressable>
      {surface !== 'scroll' && (
      <Animated.View
        testID="reader-header-chrome"
        onLayout={(e) => {
          const height = Math.ceil(e.nativeEvent.layout.height);
          if (height > 0) setHeaderMeasured(height);
        }}
        pointerEvents={headerHidden ? 'none' : 'box-none'}
        // On iOS the buttons spring away natively, but the glass panel behind them is this view's
        // to move: it slides off with them (no fade, which system glass ignores) and is then removed.
        style={[
          styles.headerChrome,
          !swift && { opacity: headerMotion.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) },
          { transform: [{ translateY: headerMotion.interpolate({ inputRange: [0, 1], outputRange: [0, -headerSlide] }) }] },
          headerHidden && (headerGone || reduceMotion) && styles.gone,
        ]}
      >
        {/* The bar keeps the settled inset, so it does not change height as the status bar goes and returns. */}
        <SafeAreaInsetsContext.Provider value={headerInsets}>
          <Header
            chapter={chapter}
            meta={meta}
            onClose={close}
            onTafsir={openTafsir}
            portion={inChapter.length > 0 && portion ? `${portion.done.length}/${portion.total}` : undefined}
            mushafSubtitle={mushafSubtitle}
            {...(swift ? { revealed: !headerHidden } : {})}
          />
        </SafeAreaInsetsContext.Provider>
      </Animated.View>
      )}
      {surface !== 'scroll' && (
        <HeaderCapsule
          shown={headerHidden && !screenReaderEnabled}
          label={[meta?.nameSimple ?? copy.surahNumber(chapter), isMushafMode ? pageText.pageLabel(mushafPage) : null].filter(Boolean).join(' · ')}
          top={stableInsets.top + 6}
          onPress={revealChrome}
        />
      )}
      {sessionBar && surface !== 'scroll' && (
        <View style={[styles.sessionBar, { top: stableInsets.top + HEADER_HEIGHT + modeSwitchHeight }]}>
          <SessionBar step="read" />
        </View>
      )}
      {layout === 'wordByWord' && autoRunning && (
        <View testID="auto-scroll-bar" style={[styles.returnPillWrap, { bottom: insets.bottom + DOCK_ESTIMATE + 16 }]}>
          <View style={[styles.returnPill, styles.autoBar, { backgroundColor: j.buttonFill, shadowColor: j.ink }]}>
            <Pressable accessibilityRole="button" accessibilityLabel={copy.freeroamSlower} onPress={autoScroll.slower} hitSlop={10} style={styles.autoStep}>
              <Text style={[styles.autoStepText, { color: j.buttonInk }]}>−</Text>
            </Pressable>
            <Text style={[styles.returnPillText, { color: j.buttonInk }]}>{copy.freeroamPace(autoScroll.minutesPerJuz)}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={copy.freeroamFaster} onPress={autoScroll.faster} hitSlop={10} style={styles.autoStep}>
              <Text style={[styles.autoStepText, { color: j.buttonInk }]}>+</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.autoScrollStop}
              onPress={() => {
                void haptics.select();
                autoStop();
              }}
              hitSlop={10}
              style={styles.autoStep}
            >
              <Text style={[styles.autoStepText, { color: j.buttonInk }]}>■</Text>
            </Pressable>
          </View>
        </View>
      )}
      {layout === 'wordByWord' && showReturnToPlaying && (
        <View style={[styles.returnPillWrap, { bottom: insets.bottom + DOCK_ESTIMATE + 16 }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={readerFooter('returnToPlaying', { key: playingVerseKey })}
            onPress={() => {
              void haptics.select();
              follow.resumeFollow();
            }}
            style={[styles.returnPill, { backgroundColor: j.buttonFill, shadowColor: j.ink }]}
          >
            <Text style={[styles.returnPillText, { color: j.buttonInk }]}>
              {`${readerFooter('returnTo', { key: playingVerseKey })} ↑`}
            </Text>
          </Pressable>
        </View>
      )}
      {surface !== 'study' && pageTickKeys.length > 0 && (
        <View style={[styles.returnPillWrap, { bottom: tickInStrip ? mushafBottom + 2 : insets.bottom + DOCK_ESTIMATE + 16 }]}>
          <PageReadButton pageKeys={pageTickKeys} learnerId={learnerId} strip={tickInStrip} />
        </View>
      )}
      <ReaderShell
        chapter={chapter}
        surface={surface}
        visibleVerse={surface === 'pages' ? mushafVisibleVerse : surface === 'scroll' ? () => scrollPlace.current ?? start.verse ?? null : visibleVerse}
        // On the Mushaf the dock hides and returns with the top bar: recitation tucks both, a tap or scroll brings them back.
        // The SwiftUI dock (not in use) has no folded pill, so on Study it keeps its old rule.
        revealed={surface === 'scroll' ? !scrollTucked : swift && surface === 'study' ? !chromeHidden || bar.collapsed : !headerHidden}
        onExpand={surface === 'scroll' ? () => setScrollReveal((n) => n + 1) : revealChrome}
        bottomInset={dockBottom}
        focused={focused}
        headerBottom={hintTop}
        autoScroll={autoSpeed}
        onAutoScroll={setAutoSpeed}
        busy={pinch.readout !== null}
        ayatShown={ayatShown}
        ayatError={surface === 'study' ? versesError : null}
        onRetryAll={retryAll}
        scrolled={scrolled}
        // A browser cannot say whether a screen reader is on (react-native-web always answers yes).
        screenReader={screenReaderEnabled && Platform.OS !== 'web'}
        onFromHere={(key) => {
          if (Number(key.split(':')[0]) === chapter && playOrToggleAyah(chapter, recitation, key, { meta: nowPlayingMeta })) void haptics.tick();
        }}
      />
    </View>
  );
}

/** The one card when the ayat could not be loaded. It replaces what was there, so it is read out. */
function AyatFailed({ error, onRetry }: { error: Error; onRetry: () => void }) {
  useEffect(() => {
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(copy.errorVerses);
  }, []);
  return (
    <View testID="study-failed" accessibilityLiveRegion="assertive">
      <ErrorCard error={error} message={copy.errorVerses} onRetry={onRetry} />
    </View>
  );
}

function KeepReaderScreenAwake() {
  useKeepAwake('jariya-reader');
  return null;
}

function readerBackground(style: TafsirReadingStyle, classicBackground: string, styledBackground: string) {
  return style === 'classic' ? classicBackground : styledBackground;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  readerBody: { flex: 1 },
  sizeReadoutWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 3 },
  sizeReadout: {
    minWidth: 76,
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  sizeReadoutText: { fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'] },
  gone: { display: 'none' },
  headerChrome: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 2 },
  loading: { paddingHorizontal: 20 },
  // The player sits on the toolbar. Folded, both shrink to round buttons at the right edge.
  bottom: { position: 'absolute', left: 0, right: 0, gap: 8 },
  bottomOpen: { alignItems: 'stretch' },
  bottomCollapsed: { alignItems: 'flex-end', paddingRight: 12 },
  audioPill: { marginHorizontal: 12, height: PILL_HEIGHT },
  mushafOverlay: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 3 },
  sessionBar: { position: 'absolute', left: 0, right: 0 },
  returnPillWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 4,
    pointerEvents: 'box-none',
  },
  returnPill: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 10,
    elevation: 4,
  },
  autoBar: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingVertical: 4 },
  autoStep: { minWidth: 36, minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  autoStepText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  returnPillText: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 13,
  },
  surahFooter: {
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 12,
    alignItems: 'center',
    gap: 12,
  },
  surahFooterCaption: {
    fontFamily: 'Inter-Medium',
    fontSize: 13,
  },
  surahFooterButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    width: '100%',
  },
  surahNavBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 23,
    borderWidth: 1,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  surahNavBtnPrimary: {
    borderWidth: 0,
  },
  surahNavBtnText: {
    flexShrink: 1,
    fontFamily: 'Inter-SemiBold',
    fontSize: 14,
  },
});
