import { router, useFocusEffect } from 'expo-router';
import { playOrToggleAyah } from './ayahActions';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { FlashList, type ListRenderItem } from '@shopify/flash-list';
import { AccessibilityInfo, Animated, AppState, Easing, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useActiveLearnerId, useChapters, useMarkDone, useRecitation, useVerses, useVersesByPage, useDailyPortion } from '../../api/queries';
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
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { GestureDetector } from 'react-native-gesture-handler';
import Reanimated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { usePinchTextSize } from './usePinchTextSize';
import { readingStyleColors, type TafsirReadingStyle } from '../../theme/readingStyles';
import { useKeepAwake } from 'expo-keep-awake';
import { useA11y } from '../../ui/a11y';
import { ErrorCard } from '../../ui/ErrorCard';
import { ShimmerList } from '../../ui/Shimmer';
import { Tip } from '../../ui/Tip';
import { SESSION_BAR_HEIGHT, SessionBar, useSessionBarVisible } from '../session/SessionBar';
import { AudioPill } from './AudioPill';
import { HEADER_HEIGHT, ReaderHeader } from './ReaderHeader';
import { ReaderToolbar } from './ReaderToolbar';
import { SurahHeader } from './SurahHeader';
import {
  changeReadingMode,
  clearCarriedPlace,
  setReadingPlaceSource,
  startingPlace,
  useModeSwitchHeight,
  useReadingMode,
} from './ReadingModeSwitch';
import { useReaderSettings } from './readerSettings';
import { useRootThread } from './rootThread';
import { StudyCredit, ThreadHint } from './StudyNotes';
import { useNowPlayingMeta } from './useNowPlayingMeta';
import { useStartingVerseHighlight } from './startingVerseHighlight';
import { AudioPillSwift } from './swift/AudioPillSwift';
import { ReaderHeaderSwift } from './swift/ReaderHeaderSwift';
import { ReaderToolbarSwift } from './swift/ReaderToolbarSwift';
import { swiftUIScreens } from '../../ui/swift/available';
import { useAutoScroll } from './useAutoScroll';
import { useTimedAutoScroll } from './freeroam/useTimedAutoScroll';
import { useCollapsingBar } from './useCollapsingBar';
import { useReadingTimer } from './useReadingTimer';
import { translationForDisplay, VerseTile, type DailyPortionMark } from './VerseTile';
import { MushafLine, MushafPageFooter, type MushafItem } from './MushafLines';
import { FreeroamReader } from './FreeroamReader';
import { MushafPager, type MushafPagerHandle } from './MushafPager';
import { MushafOverlay } from './MushafOverlay';
import { getMushafStyle } from './mushafStyles';
import { mushafEdition, type MushafEditionId } from './mushafEditions';
import { localDate } from '../../api/dates';
import { useGuestNudges } from '../guest/guestNudges';
import { inMvp } from '../mvp';

const PILL_HEIGHT = 56;
/** Height of the Freeroam bar before it has been measured: buttons, padding and the home indicator. */
const FREEROAM_BAR_ESTIMATE = 84;
/** Room under the text for the player (56), the toolbar (64), their gaps and the margin. */
/** Words in the Quran (about 77,430) shared over 30 juz. */
const WORDS_PER_JUZ = 2581;
const BOTTOM_CLEARANCE = 56 + 8 + 64 + 16 + 24;
const EMPTY_VERSES: readonly Verse[] = [];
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

export function ReaderScreen({ chapter, initialVerse, initialPage, initialPrint }: Props) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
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
  const showTranslation = useReaderSettings((s) => s.showTranslation);
  const showWordMeanings = useReaderSettings((s) => s.showWordMeanings);
  const showTransliteration = useReaderSettings((s) => s.showTransliteration);
  const showKnownWords = useReaderSettings((s) => s.showKnownWords);
  const recallMode = useReaderSettings((s) => s.recallMode);
  const recallHide = useReaderSettings((s) => s.recallHide);
  const pronounceOnTap = useReaderSettings((s) => s.pronounceOnTap);
  const tajweed = useReaderSettings((s) => s.tajweed);
  const translationId = useReaderSettings((s) => s.translationId);
  const reciterId = useReaderSettings((s) => s.reciterId);
  const reciterKind = useReaderSettings((s) => s.reciterKind);
  const reciterSource = useReaderSettings((s) => s.reciterSource);
  const readerStyle = useReaderSettings((s) => s.readerStyle);
  const keepScreenOn = useReaderSettings((s) => s.keepScreenOn);
  const layout = useReaderSettings((s) => s.layout);
  // Chrome is visible by default in every layout. The reader's Back/Close, map, search,
  // bookmark and settings buttons must be reachable the moment the screen opens — a fully
  // hidden-by-default Mushaf left no tappable controls at all. Tapping the page still hides
  // it for immersive reading (see toggleChrome), but that is now an explicit user choice.
  const chromeHidden = chromeOverride ?? false;
  // The recitation starting tucks the top bar away by itself, so nothing sits over the text while it
  // plays. It is kept apart from `chromeHidden` because the Mushaf's page controls must stay up.
  const [playTucked, setPlayTucked] = useState(false);
  const headerHidden = chromeHidden || playTucked;
  // The bar slides up by its whole height: a blurred bar keeps showing through a fade alone, so a
  // shorter slide leaves its lower edge (the mode switch) on screen.
  const [headerMeasured, setHeaderMeasured] = useState(0);
  // Once it has slid away the bar is taken off the screen altogether: system glass ignores a
  // fade on the view around it, so a merely transparent bar can leave its glass showing.
  const [headerGone, setHeaderGone] = useState(false);
  const highlightStyle = useReaderSettings((s) => s.highlightStyle);
  const readerColors = readingStyleColors(readerStyle, j);
  const mushafStyle = getMushafStyle(useReaderSettings((s) => s.mushafStyle));
  const isMushafMode = layout === 'mushaf';
  // The page-fetch query is already cached by the pager; reading it here gives the header its
  // "Page N, Juz' N" subtitle without a second request.
  const { data: pageVerses } = useVersesByPage(isMushafMode ? mushafPage : 0, translationId, mushafEdition(script));
  const mushafJuz = pageVerses?.[0]?.juzNumber ?? 0;
  const mushafSubtitle = isMushafMode && mushafJuz > 0 ? `Page ${mushafPage}, Juz' ${mushafJuz}` : undefined;

  const { data: chapters, error: chaptersError } = useChapters();
  const meta = chapters?.find((c) => c.id === chapter);
  // Without the chapter list, fall back to a plain title and the usual basmala rule.
  const noMeta = !meta && !!chaptersError;
  const showBismillah = meta ? meta.bismillahPre : noMeta && chapter !== 1 && chapter !== 9;
  const verses = useVerses(chapter, translationId);
  // The same list Play uses (usePlayAction): a whole-surah or other-source reciter has its own.
  const recitation = useRecitation(reciterId, chapter, reciterKind, reciterSource).data;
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
  const portion = useDailyPortion(learnerId).data?.portion ?? null;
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
  const headerSlide = Math.max(headerMeasured, stableInsets.top + HEADER_HEIGHT + modeSwitchHeight) + HEADER_SHADOW;
  const mushafTop = stableInsets.top + HEADER_HEIGHT + modeSwitchHeight + (sessionBar ? SESSION_BAR_HEIGHT : 0) + 16;
  const mushafBottom = stableInsets.bottom + 4;
  const keys = useMemo(() => verses.data?.map((v) => v.verseKey), [verses.data]);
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
    if (!start.verse || !verses.data) return -1;
    return verses.data.findIndex((v) => v.verseNumber === start.verse);
  }, [start.verse, verses.data]);
  const follow = useAutoScroll<ReaderListItem>(chapter, keys, headerBottom, bottomInset, indexForKey, initialIndex);
  const { list, onScrollBeginDrag: followPause, onScroll: followScroll } = follow;
  // Auto Scroll in the list: the same steady pace as Free roam. A juz is measured in words here
  // (about 2,580), so the minutes-per-juz figure is close but not exact.
  const scrollOffset = useRef(0);
  const [contentHeight, setContentHeight] = useState(0);
  const chapterWords = useMemo(
    () => (verses.data ?? []).reduce((n, v) => n + v.words.filter((w) => w.charType !== 'end').length, 0),
    [verses.data],
  );
  const autoScroll = useTimedAutoScroll(list as never, {
    pxPerJuz: contentHeight > 0 && chapterWords > 0 ? (contentHeight * WORDS_PER_JUZ) / chapterWords : 24000,
    offsetRef: scrollOffset,
    remainingPx: 0,
    reduceMotion,
  });
  const { running: autoRunning, start: autoStart, stop: autoStop, noteUserDrag: autoDrag } = autoScroll;
  // The controls fold away while the recitation plays and while the reader scrolls the text down,
  // and return on pause, on the way up, and on a tap.
  const playing = usePlayer((s) => s.chapter === chapter && s.playing);
  // A tapped word interrupts the recitation for a second; the bars stay as they are through it.
  const reciting = usePlayer((s) => s.chapter === chapter && (s.playing || s.interlude));
  const playingVerseKey = usePlayer((s) => (s.chapter === chapter && s.playing ? s.verseKey : null));
  const anyPlayback = usePlayer((s) => s.playing);
  const playbackControlsNeeded = usePlayer((s) => s.chapter !== null && (s.verseKey !== null || s.loading || s.playing));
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
  useFocusEffect(useCallback(() => {
    setChromeOverride(null);
    return () => setChromeOverride(null);
  }, []));
  const { onScrollBeginDrag: barBeginDrag, onScroll: barScroll, expand: barExpand } = bar;
  const onScrollBeginDrag = useCallback(() => {
    followPause();
    barBeginDrag();
    autoDrag();
    if (!screenReaderEnabled) setChromeOverride(true);
  }, [followPause, barBeginDrag, autoDrag, screenReaderEnabled]);
  const expandAll = useCallback(() => {
    barExpand();
    revealChrome();
  }, [barExpand, revealChrome]);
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
      const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
      scrollOffset.current = contentOffset?.y ?? 0;
      const total = contentSize?.height ?? 0;
      if (total <= 0) return;
      // The list measures ayahs as they scroll in, so the total drifts; only a real change is worth a render.
      setContentHeight((previous) => (Math.abs(total - previous) > total * 0.02 ? total : previous));
      // The end of the surah ends Auto Scroll.
      if (autoRunning && scrollOffset.current + (layoutMeasurement?.height ?? 0) >= total - 2) autoStop();
    },
    [followScroll, barScroll, autoRunning, autoStop],
  );
  // The recitation moves the text itself, and the other layouts have no list to move.
  useEffect(() => {
    if (autoRunning && (anyPlayback || layout !== 'wordByWord')) autoStop();
  }, [autoRunning, anyPlayback, layout, autoStop]);

  const startingVerseKey = layout === 'mushaf' && start.verse && initialIndex >= 0
    ? `${chapter}:${start.verse}`
    : null;
  const highlightedStartingVerseKey = useStartingVerseHighlight(startingVerseKey);

  const firstVisible = useRef<number | null>(null);
  const [visibleVerseKeys, setVisibleVerseKeys] = useState<string[]>([]);
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: { item: ReaderListItem }[] }) => {
    // Nothing over the threshold (inside a very tall ayah): keep the last ayah seen.
    const first = viewableItems.find(({ item }) => !('type' in item) || item.type === 'line')?.item;
    if (first) firstVisible.current = 'type' in first ? (first.type === 'line' ? first.firstVerseNumber : firstVisible.current) : first.verseNumber;
    const keysInView = viewableItems
      .map(({ item }) => ('type' in item ? null : item.verseKey))
      .filter((k): k is string => k !== null);
    setVisibleVerseKeys((prev) => {
      if (prev.length === keysInView.length && prev.every((k, i) => k === keysInView[i])) return prev;
      return keysInView;
    });
  }, []);
  const showReturnToPlaying = layout !== 'mushaf'
    && playing
    && playingVerseKey !== null
    && visibleVerseKeys.length > 0
    && !visibleVerseKeys.includes(playingVerseKey);
  // Before the list reports (its first 250 ms), the ayah the reader opened at stands in.
  const visibleVerse = useCallback(() => firstVisible.current ?? start.verse ?? null, [start.verse]);
  const mushafVisibleVerse = useCallback(
    () => pageVerses?.find((v) => v.verseKey.startsWith(`${chapter}:`))?.verseNumber ?? start.verse ?? null,
    [pageVerses, chapter, start.verse],
  );

  // The mode switch asks which ayah is on screen through this; Free roam answers for itself.
  useEffect(() => {
    if (layout === 'freeroam') return undefined;
    // Away from the Study list its last report is stale: the carried ayah stands in until it reports again.
    if (layout !== 'wordByWord') firstVisible.current = null;
    const read = layout === 'mushaf' ? mushafVisibleVerse : visibleVerse;
    setReadingPlaceSource(() => {
      const verse = read();
      return verse ? { chapter, verse } : null;
    });
    return () => setReadingPlaceSource(null);
  }, [layout, chapter, visibleVerse, mushafVisibleVerse]);

  // The playback sheet asks which ayah is on screen through this.
  useEffect(() => {
    setVisibleVerseSource(visibleVerse);
    return () => setVisibleVerseSource(null);
  }, [visibleVerse]);

  // Remember where the reader stopped (playing ayah, else first on screen). The
  // recitation keeps going after close; the now-playing pill controls it.
  useEffect(() => {
    const save = () => {
      // Null means sign-out cleared it; never bring a previous user's place back.
      if (useReaderPosition.getState().lastReaderPath === null) return;
      const { chapter: playingChapter, verseKey } = usePlayer.getState();
      const playingVerse = playingChapter === chapter && verseKey ? Number(verseKey.split(':')[1]) : null;
      const verse = playingVerse ?? visibleVerse();
      useReaderPosition.getState().set(`/reader/${chapter}${verse ? `?verse=${verse}` : ''}`);
    };
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') save();
    });
    return () => {
      sub.remove();
      save();
    };
  }, [chapter, initialVerse, visibleVerse]);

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
  const swift = swiftUIScreens();
  const Header = swift ? ReaderHeaderSwift : ReaderHeader;
  const Pill = swift ? AudioPillSwift : AudioPill;
  const Toolbar = swift ? ReaderToolbarSwift : ReaderToolbar;

  const fadeMs = reduceMotion ? 0 : HIGHLIGHT_MS;
  const renderItem = useCallback<ListRenderItem<ReaderListItem>>(
    ({ item }) => (
      'type' in item
        ? item.type === 'line'
          ? (
            <>
              {layout === 'mushaf' && item.firstVerseNumber === 1 && (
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
          : <MushafPageFooter pageNumber={item.pageNumber} />
        : <VerseTile
            verse={item}
            dailyPortion={dailyPortionMark(item.verseKey)}
            fadeMs={fadeMs}
            onMarkDone={onMarkDone}
            onPlayAyah={onPlayAyah}
            learnerId={learnerId}
            knownLemmas={knownLemmas}
          />
    ),
    [layout, meta, chapter, showBismillah, fontScale, script, readerStyle, readerColors.text, tajweed, highlightStyle, dailyPortionMark, fadeMs, highlightedStartingVerseKey, onMarkDone, onPlayAyah, learnerId, knownLemmas],
  );

  const studyQuickBar = useMemo(() => {
    const canTajweed = script === 'uthmani' || script === 'naskh';
    const settings = useReaderSettings.getState();
    const border = readerStyle === 'classic' ? j.outline : withAlpha(readerColors.text, 0.16);
    const chipBg = readerStyle === 'classic' ? j.surface : withAlpha(readerColors.text, 0.06);
    const activeBg = withAlpha(j.accent, 0.14);
    const activeBorder = withAlpha(j.accent, 0.45);
    const chipInk = readerStyle === 'classic' ? j.ink : readerColors.text;
    const chips: { key: string; label: string; active: boolean; disabled?: boolean; onPress: () => void }[] = [
      { key: 'meanings', label: copy.wordLineMeaning, active: showWordMeanings, onPress: () => settings.setWordLine(showWordMeanings ? 'arabic' : 'meaning') },
      { key: 'known', label: copy.readerChipKnownWords, active: showKnownWords, onPress: () => settings.setShowKnownWords(!showKnownWords) },
      { key: 'translit', label: copy.wordLineTranslit, active: showTransliteration && !showWordMeanings, onPress: () => settings.setWordLine(showTransliteration && !showWordMeanings ? 'arabic' : 'translit') },
      { key: 'tajweed', label: copy.readerChipTajweed, active: canTajweed && tajweed, disabled: !canTajweed, onPress: () => settings.setTajweed(!tajweed) },
      { key: 'auto-scroll', label: copy.freeroamAutoScroll, active: autoRunning, disabled: anyPlayback, onPress: () => (autoRunning ? autoStop() : autoStart()) },
      { key: 'recall', label: copy.readerChipRecall, active: recallMode, onPress: () => settings.setRecallMode(!recallMode) },
      ...(recallMode ? [{ key: 'recall-arabic', label: `${copy.recallHides}: ${copy.recallHideArabic}`, active: recallHide === 'arabic', onPress: () => settings.setRecallHide(recallHide === 'arabic' ? 'meaning' : 'arabic') }] : []),
      { key: 'pronounce', label: copy.readerChipTapToHear, active: pronounceOnTap, onPress: () => settings.setPronounceOnTap(!pronounceOnTap) },
    ];
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.studyBar}
        accessibilityLabel="Word-by-word study controls"
      >
        {chips.map((c) => (
          <Pressable
            key={c.key}
            accessibilityRole="switch"
            accessibilityLabel={c.label}
            accessibilityState={{ checked: c.active, disabled: !!c.disabled }}
            disabled={c.disabled}
            onPress={() => {
              void haptics.select();
              c.onPress();
            }}
            style={[
              styles.studyChip,
              {
                backgroundColor: c.active ? activeBg : chipBg,
                borderColor: c.active ? activeBorder : border,
                opacity: c.disabled ? 0.4 : 1,
              },
            ]}
          >
            <Text style={[styles.studyChipText, { color: c.active ? j.accent : chipInk }]}>
              {c.label}
            </Text>
          </Pressable>
        ))}
        {canTajweed && tajweed ? (
          <Pressable
            testID="study-tajweed-key"
            accessibilityRole="button"
            accessibilityLabel={copy.tajweedLegendTitle}
            onPress={() => {
              void haptics.select();
              router.push(`/reader/tajweed?chapter=${chapter}` as never);
            }}
            style={[styles.studyChip, { backgroundColor: chipBg, borderColor: border }]}
          >
            <Text style={[styles.studyChipText, { color: chipInk }]}>{copy.tajweedLegendTitle}</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    );
  }, [script, readerStyle, j.outline, j.surface, j.accent, j.ink, readerColors.text, showWordMeanings, showKnownWords, showTransliteration, tajweed, recallMode, recallHide, autoRunning, autoStart, autoStop, anyPlayback, pronounceOnTap]);

  const surahHeader = useMemo(
    () => (
      <>
        <Tip id="reader" hidden={anyPlayback} />
        <SurahHeader chapter={meta} chapterId={chapter} showBismillah={!!showBismillah} fontScale={fontScale} script={script} textColor={readerStyle === 'classic' ? undefined : readerColors.text} />
        {studyQuickBar}
        <ThreadHint color={readerStyle === 'classic' ? undefined : withAlpha(readerColors.text, 0.72)} />
      </>
    ),
    [meta, chapter, showBismillah, fontScale, script, readerStyle, readerColors.text, anyPlayback, studyQuickBar],
  );
  const prevChapterMeta = chapter > 1 ? chapters?.find((c) => c.id === chapter - 1) : undefined;
  const nextChapterMeta = chapter < 114 ? chapters?.find((c) => c.id === chapter + 1) : undefined;
  const firstTranslation = verses.data?.[0]?.translations[0]?.resourceName;
  const creditName = showTranslation && firstTranslation ? translationForDisplay(firstTranslation).trim() || null : null;
  const surahFooter = useMemo(() => {
    const border = readerStyle === 'classic' ? j.outline : withAlpha(readerColors.text, 0.16);
    const labelColor = readerStyle === 'classic' ? j.ink : readerColors.text;
    const subColor = readerStyle === 'classic' ? j.soft : withAlpha(readerColors.text, 0.72);
    return (
      <View style={styles.surahFooter}>
        <StudyCredit translation={creditName} color={subColor} />
        <Text style={[styles.surahFooterCaption, { color: subColor }]}>
          {meta ? `End of ${meta.nameSimple}` : `End of Surah ${chapter}`}
        </Text>
        <View style={styles.surahFooterButtons}>
          {chapter > 1 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Previous surah${prevChapterMeta ? `: ${prevChapterMeta.nameSimple}` : ''}`}
              onPress={() => {
                void haptics.select();
                router.replace(`/reader/${chapter - 1}` as never);
              }}
              style={[styles.surahNavBtn, { borderColor: border }]}
            >
              <Text numberOfLines={1} style={[styles.surahNavBtnText, { color: labelColor }]}>
                {`‹ ${prevChapterMeta ? prevChapterMeta.nameSimple : `Surah ${chapter - 1}`}`}
              </Text>
            </Pressable>
          )}
          {chapter < 114 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Next surah${nextChapterMeta ? `: ${nextChapterMeta.nameSimple}` : ''}`}
              onPress={() => {
                void haptics.select();
                router.replace(`/reader/${chapter + 1}` as never);
              }}
              style={[styles.surahNavBtn, styles.surahNavBtnPrimary, { backgroundColor: j.buttonFill, borderColor: j.buttonFill }]}
            >
              <Text numberOfLines={1} style={[styles.surahNavBtnText, { color: j.buttonInk }]}>
                {`Next: ${nextChapterMeta ? nextChapterMeta.nameSimple : `Surah ${chapter + 1}`} ›`}
              </Text>
            </Pressable>
          )}
        </View>
      </View>
    );
  }, [chapter, meta, prevChapterMeta, nextChapterMeta, readerStyle, readerColors.text, j.outline, j.ink, j.soft, j.buttonFill, j.buttonInk, creditName]);

  const toggleChrome = useCallback(() => {
    // A top bar tucked by the recitation comes back on the first tap, with everything else.
    if (playTucked) return revealChrome();
    setChromeOverride((hidden) => !(hidden ?? false));
  }, [playTucked, revealChrome]);
  const handleMushafJump = useCallback((page: number) => pagerRef.current?.goToPage(page), []);
  // The Mushaf page keeps the SAME geometry whether the chrome is shown or hidden — only the
  // chrome fades. This is what keeps every page static when the widget disappears.
  const top = isMushafMode ? mushafTop : headerBottom + 8;
  // In Mushaf / Freeroam mode, mount the pager IMMEDIATELY as soon as we know which printed page to open
  // (from `initialPage` or the cached chapter `firstPage`) — never block on fetching all 286
  // verses of a long surah before rendering page 1!
  // The opening page comes from the bundled page tables, so the Mushaf never waits on the
  // surah's verses (they arrive later and only feed recitation following).
  const canMountMushafImmediately = isMushafMode;
  let body;
  if (layout === 'freeroam') {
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
        bottom={insets.bottom + FREEROAM_BAR_ESTIMATE + 24}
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
      />
    );
  } else if (verses.error) {
    body = (
      <View style={{ paddingTop: top }}>
        <ErrorCard error={verses.error} message={copy.errorVerses} onRetry={() => void verses.refetch()} />
      </View>
    );
  } else if (verses.isLoading || !verses.data) {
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
        data={verses.data as ReaderListItem[]}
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
        ListFooterComponent={surahFooter}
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
      <StatusBar
        hidden={headerHidden}
        style={isMushafMode ? (mushafStyle.isDark ? 'light' : 'dark') : undefined}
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
      {layout !== 'freeroam' && (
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
      {sessionBar && layout !== 'freeroam' && (
        <View style={[styles.sessionBar, { top: stableInsets.top + HEADER_HEIGHT + modeSwitchHeight }]}>
          <SessionBar step="read" />
        </View>
      )}
      {isMushafMode && !chromeHidden && (
        <View style={[styles.mushafOverlay, { bottom: insets.bottom + 16 }]}>
          <MushafOverlay
            chapter={chapter}
            page={mushafPage}
            onJump={handleMushafJump}
            visibleVerse={mushafVisibleVerse}
            onTafsir={openTafsir}
          />
        </View>
      )}
      {layout === 'wordByWord' && autoRunning && (
        <View testID="auto-scroll-bar" style={[styles.returnPillWrap, { bottom: insets.bottom + (bar.collapsed ? 84 : 152) }]}>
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
        <View style={[styles.returnPillWrap, { bottom: insets.bottom + (bar.collapsed ? 84 : 152) }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Return to playing ayah ${playingVerseKey}`}
            onPress={() => {
              void haptics.select();
              follow.resumeFollow();
            }}
            style={[styles.returnPill, { backgroundColor: j.buttonFill, shadowColor: j.ink }]}
          >
            <Text style={[styles.returnPillText, { color: j.buttonInk }]}>
              {`Return to ${playingVerseKey} ↑`}
            </Text>
          </Pressable>
        </View>
      )}
      {/* The Mushaf pager and Freeroam carry their own playback controls, so the audio pill is Study view's alone. */}
      {layout === 'wordByWord' && (
        <View
          testID="reader-bottom-stack"
          pointerEvents="box-none"
          style={[styles.bottom, { bottom: insets.bottom + 16 }, bar.collapsed ? styles.bottomCollapsed : styles.bottomOpen]}
        >
          <Animated.View
            pointerEvents={chromeHidden && !playbackControlsNeeded && !bar.collapsed ? 'none' : 'box-none'}
            style={[
              bar.collapsed ? undefined : styles.audioPill,
              { opacity: chromeHidden && !playbackControlsNeeded && !bar.collapsed ? 0 : 1 },
            ]}
          >
            <Pill chapter={chapter} visibleVerse={visibleVerse} collapsed={bar.collapsed} />
          </Animated.View>
          <Animated.View
            testID="reader-toolbar-chrome"
            pointerEvents={chromeHidden && !bar.collapsed ? 'none' : 'auto'}
            style={swift
              ? undefined
              : {
                  opacity: bar.collapsed ? 1 : toolbarMotion.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
                  transform: [{ translateY: bar.collapsed ? 0 : toolbarMotion.interpolate({ inputRange: [0, 1], outputRange: [0, 72] }) }],
                }}
          >
            <Toolbar chapter={chapter} visibleVerse={visibleVerse} collapsed={bar.collapsed} onExpand={expandAll} {...(swift ? { revealed: !chromeHidden || bar.collapsed } : {})} />
          </Animated.View>
        </View>
      )}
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
  studyBar: {
    paddingHorizontal: 14,
    paddingBottom: 8,
    gap: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  studyChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  studyChipText: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 12,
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  surahNavBtnPrimary: {
    borderWidth: 0,
  },
  surahNavBtnText: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 14,
  },
});
