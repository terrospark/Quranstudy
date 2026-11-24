import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { FlashList, type ListRenderItem } from '@shopify/flash-list';
import { AccessibilityInfo, Animated, AppState, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useActiveLearnerId, useChapters, useJuzs, useMarkDone, useRecitation, useVerses, useVersesByPage, useDailyPortion } from '../../api/queries';
import { useKnownWords } from '../../api/vocab';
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
import { useReaderSettings } from './readerSettings';
import { useNowPlayingMeta } from './useNowPlayingMeta';
import { useStartingVerseHighlight } from './startingVerseHighlight';
import { AudioPillSwift } from './swift/AudioPillSwift';
import { ReaderHeaderSwift } from './swift/ReaderHeaderSwift';
import { ReaderToolbarSwift } from './swift/ReaderToolbarSwift';
import { swiftUIScreens } from '../../ui/swift/available';
import { useAutoScroll } from './useAutoScroll';
import { useCollapsingBar } from './useCollapsingBar';
import { useReadingTimer } from './useReadingTimer';
import { VerseTile, type DailyPortionMark } from './VerseTile';
import { MushafLine, MushafPageFooter, type MushafItem } from './MushafLines';
import { FreeroamReader } from './FreeroamReader';
import { MushafPager, type MushafPagerHandle } from './MushafPager';
import { MushafOverlay } from './MushafOverlay';
import { getMushafStyle } from './mushafStyles';
import { chapterForEditionPage, mushafEdition, pageForVerseKey, type MushafEditionId } from './mushafEditions';
import { localDate } from '../../api/dates';
import { useGuestNudges } from '../guest/guestNudges';
import { VoiceCommandSheet } from './VoiceCommandSheet';
import { parseVoiceCommand } from './voiceCommands';
import { useVoiceWordSelection } from './voiceWordSelection';
import type { ReaderLayout } from './readerSettings';

const PILL_HEIGHT = 56;
/** Room under the text for the player (56), the toolbar (64), their gaps and the margin. */
const BOTTOM_CLEARANCE = 56 + 8 + 64 + 16 + 24;
const EMPTY_VERSES: readonly Verse[] = [];
const EMPTY_LEMMAS: ReadonlySet<string> = new Set();

function parseReaderPosition(path: string): { chapter: number; verse?: number; page?: number; print?: string } | null {
  const match = /^\/reader\/(\d+)(?:\?([^#]*))?$/.exec(path);
  if (!match) return null;
  const chapter = Number(match[1]);
  const params = new URLSearchParams(match[2] ?? '');
  const verse = Number(params.get('verse'));
  const page = Number(params.get('page'));
  return {
    chapter,
    ...(Number.isInteger(verse) && verse > 0 ? { verse } : {}),
    ...(Number.isInteger(page) && page > 0 ? { page } : {}),
    ...(params.get('print') ? { print: params.get('print')! } : {}),
  };
}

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
  const [voiceVisible, setVoiceVisible] = useState(false);
  const [pendingPageJump, setPendingPageJump] = useState<number | null>(null);
  const [freeroamTargetVerse, setFreeroamTargetVerse] = useState<number | undefined>();
  const positionInitialized = useRef(false);
  const lastLayout = useRef(useReaderSettings.getState().layout);
  const pendingLayoutRestore = useRef<ReaderLayout | null>(null);
  const skipNextLayoutRestore = useRef(false);
  const pagerRef = useRef<MushafPagerHandle>(null);
  const headerMotion = useRef(new Animated.Value(0)).current;
  const toolbarMotion = useRef(new Animated.Value(0)).current;
  const fontScale = useReaderSettings((s) => s.fontScale);
  const script = useReaderSettings((s) => s.script);
  const showTranslation = useReaderSettings((s) => s.showTranslation);
  const showWordMeanings = useReaderSettings((s) => s.showWordMeanings);
  const showTransliteration = useReaderSettings((s) => s.showTransliteration);
  const recallMode = useReaderSettings((s) => s.recallMode);
  const pronounceOnTap = useReaderSettings((s) => s.pronounceOnTap);
  const tajweed = useReaderSettings((s) => s.tajweed);
  const translationScale = useReaderSettings((s) => s.translationScale);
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
  const { data: juzs } = useJuzs();
  const meta = chapters?.find((c) => c.id === chapter);
  // Without the chapter list, fall back to a plain title and the usual basmala rule.
  const noMeta = !meta && !!chaptersError;
  const showBismillah = meta ? meta.bismillahPre : noMeta && chapter !== 1 && chapter !== 9;
  const verses = useVerses(chapter, translationId);
  const voiceWords = useMemo(
    () => (verses.data ?? []).flatMap((verse) =>
      verse.words
        .filter((word) => word.charType === 'word' && !!word.audioUrl)
        .map((word) => ({
          location: word.location,
          audioUrl: word.audioUrl!,
          verseKey: verse.verseKey,
          verseNumber: verse.verseNumber,
        })),
    ),
    [verses.data],
  );
  useEffect(() => {
    if (layout !== 'wordByWord') {
      useVoiceWordSelection.getState().clearPendingStep();
      return;
    }
    if (!voiceWords.length) return;
    const direction = useVoiceWordSelection.getState().pendingDirection;
    if (!direction) return;
    const word = direction > 0 ? voiceWords[0] : voiceWords[voiceWords.length - 1];
    useVoiceWordSelection.getState().select(word!.location);
    void usePlayer.getState().playWord(word!.audioUrl);
  }, [chapter, layout, voiceWords]);
  const recitation = useRecitation(reciterId, chapter, reciterKind, reciterSource).data;
  const nowPlayingMeta = useNowPlayingMeta(chapter);
  const learnerId = useActiveLearnerId();
  const knownWords = useKnownWords(learnerId, chapter);
  const knownLemmasKey = useMemo(() => (knownWords.data?.lemmas ?? []).join(','), [knownWords.data]);
  const knownLemmas = useMemo(
    () => (knownLemmasKey ? new Set(knownLemmasKey.split(',')) : EMPTY_LEMMAS),
    [knownLemmasKey],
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
      const player = usePlayer.getState();
      if (player.chapter === chapter && player.verseKey === verseKey) {
        void haptics.tick();
        player.toggle();
        return;
      }
      if (!recitation) return;
      void haptics.tick();
      void player.playChapter(chapter, recitation, verseKey, { meta: nowPlayingMeta });
    },
    [chapter, recitation, nowPlayingMeta],
  );
  const onLoopAyah = useCallback(
    (verseKey: string) => {
      if (!recitation) return;
      void haptics.select();
      void usePlayer.getState().playChapter(chapter, recitation, verseKey, {
        range: 'ayah',
        prefs: { repeatAyah: 5, repeatRange: 1, rate: 0.75, translationAudio: false },
        meta: nowPlayingMeta,
      });
    },
    [chapter, recitation, nowPlayingMeta],
  );

  // While this reader is open it saves its own place; the player follows the recitation only after.
  useEffect(() => markReaderMounted(chapter), [chapter]);
  // Days spent reading decide when a guest is first invited to make an account (on Today, not here).
  useEffect(() => {
    useGuestNudges.getState().noteReadingDay(localDate());
  }, []);
  // The sheet's Play choice belongs to this chapter; opening another surah drops it.
  useEffect(() => usePlayRange.getState().enterChapter(chapter), [chapter]);

  // Seed the current layout's path once; later layout changes restore that layout's saved place.
  useEffect(() => {
    if (positionInitialized.current) return;
    positionInitialized.current = true;
    const path = layout === 'mushaf'
      ? `/reader/${chapter}?page=${initialPage ?? mushafPage}${initialVerse ? `&verse=${initialVerse}` : ''}&print=${initialPrint ?? mushafEdition(script).id}`
      : `/reader/${chapter}${initialVerse ? `?verse=${initialVerse}` : ''}`;
    useReaderPosition.getState().setForLayout(layout, path);
  }, [chapter, initialVerse, initialPage, initialPrint, layout, mushafPage, script]);

  // During a guided session a bar sits under the header, so the text starts below both.
  const sessionBar = useSessionBarVisible('read');
  const headerBottom = insets.top + HEADER_HEIGHT + (sessionBar ? SESSION_BAR_HEIGHT : 0);
  // Printed page frame clears the 2-line top header bar (surah name + "Page N, Juz' N") so
  // the top bar never overlaps the page's Juz'/Surah strip or top ayahs.
  const mushafTop = stableInsets.top + HEADER_HEIGHT + (sessionBar ? SESSION_BAR_HEIGHT : 0) + 16;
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
  const follow = useAutoScroll<ReaderListItem>(chapter, keys, headerBottom, bottomInset, indexForKey);
  const { list, onScrollBeginDrag: followPause, onScroll: followScroll } = follow;
  const { scrollTo: scrollToVerseIndex } = follow;
  // The controls fold away while the recitation plays and while the reader scrolls the text down,
  // and return on pause, on the way up, and on a tap.
  const playing = usePlayer((s) => s.chapter === chapter && s.playing);
  const playingVerseKey = usePlayer((s) => (s.chapter === chapter && s.playing ? s.verseKey : null));
  const anyPlayback = usePlayer((s) => s.playing);
  const playbackControlsNeeded = usePlayer((s) => s.chapter !== null && (s.verseKey !== null || s.loading || s.playing));
  const revealChrome = useCallback(() => setChromeOverride(false), []);
  const bar = useCollapsingBar(playing || isMushafMode, revealChrome);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isScreenReaderEnabled().then((enabled) => {
      if (alive) {
        setScreenReaderEnabled(enabled);
        if (enabled) setChromeOverride(false);
      }
    });
    const subscription = AccessibilityInfo.addEventListener('screenReaderChanged', (enabled) => {
      setScreenReaderEnabled(enabled);
      if (enabled) setChromeOverride(false);
    });
    return () => {
      alive = false;
      subscription.remove();
    };
  }, []);
  useEffect(() => {
    const toValue = chromeHidden ? 1 : 0;
    if (reduceMotion) {
      headerMotion.setValue(toValue);
      toolbarMotion.setValue(toValue);
      return;
    }
    const animations = [
      Animated.timing(headerMotion, { toValue, duration: 180, useNativeDriver: true }),
      Animated.timing(toolbarMotion, { toValue, duration: 180, useNativeDriver: true }),
    ];
    Animated.parallel(animations).start();
    return () => animations.forEach((animation) => animation.stop());
  }, [chromeHidden, reduceMotion, headerMotion, toolbarMotion]);
  useFocusEffect(useCallback(() => {
    setChromeOverride(null);
    return () => setChromeOverride(null);
  }, []));
  const { onScrollBeginDrag: barBeginDrag, onScroll: barScroll } = bar;
  const onScrollBeginDrag = useCallback(() => {
    followPause();
    barBeginDrag();
    if (!screenReaderEnabled) setChromeOverride(true);
  }, [followPause, barBeginDrag, screenReaderEnabled]);
  const expandAll = useCallback(() => {
    bar.expand();
    setChromeOverride(false);
  }, [bar.expand]);
  // Scrolling back up (or reaching the top) brings the bars back.
  const barCollapsed = bar.collapsed;
  useEffect(() => {
    if (!barCollapsed) setChromeOverride(false);
  }, [barCollapsed]);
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
    },
    [followScroll, barScroll],
  );

  // Open at the requested ayah. The list mounts only once the verses are in, so this is right
  // on its first render and the list never shows ayah 1 first.
  const initialIndex = useMemo(() => {
    if (!initialVerse || !verses.data) return -1;
    return verses.data.findIndex((v) => v.verseNumber === initialVerse);
  }, [initialVerse, verses.data]);
  const startingVerseKey = layout === 'mushaf' && initialVerse && initialIndex >= 0
    ? `${chapter}:${initialVerse}`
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
  const visibleVerse = useCallback(() => firstVisible.current ?? initialVerse ?? null, [initialVerse]);
  const mushafVisibleVerse = useCallback(
    () => pageVerses?.find((v) => v.verseKey.startsWith(`${chapter}:`))?.verseNumber ?? initialVerse ?? null,
    [pageVerses, chapter, initialVerse],
  );

  useEffect(() => {
    if (lastLayout.current !== layout) {
      lastLayout.current = layout;
      if (skipNextLayoutRestore.current) {
        skipNextLayoutRestore.current = false;
        pendingLayoutRestore.current = null;
        return;
      }
      pendingLayoutRestore.current = layout;
    }

    const targetLayout = pendingLayoutRestore.current;
    if (!targetLayout) return;
    const position = useReaderPosition.getState();
    const path = position.lastReaderPaths[targetLayout] ?? position.lastReaderPath;
    if (!path) {
      pendingLayoutRestore.current = null;
      return;
    }
    const target = parseReaderPosition(path);
    if (!target) {
      pendingLayoutRestore.current = null;
      return;
    }
    if (target.chapter !== chapter) {
      pendingLayoutRestore.current = null;
      position.setForLayout(targetLayout, path);
      router.replace(path as never);
      return;
    }

    if (targetLayout === 'mushaf') {
      const edition = mushafEdition(script);
      const page = target.print === edition.id
        ? target.page
        : target.verse
          ? pageForVerseKey(edition, `${target.chapter}:${target.verse}`)
          : target.page;
      if (page) {
        setMushafPage(page);
        pagerRef.current?.goToPage(page);
      }
    } else if (target.verse && verses.data) {
      firstVisible.current = target.verse;
      if (targetLayout === 'freeroam') {
        setFreeroamTargetVerse(target.verse);
      } else {
        const index = indexForKey(`${chapter}:${target.verse}`);
        if (index >= 0) scrollToVerseIndex(index, true);
      }
    }
    position.setForLayout(targetLayout, path);
    pendingLayoutRestore.current = null;
  }, [layout, chapter, verses.data, script, indexForKey, scrollToVerseIndex]);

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
      const verse = playingVerse ?? (layout === 'mushaf' ? mushafVisibleVerse() : visibleVerse());
      const path = layout === 'mushaf'
        ? `/reader/${chapter}?page=${mushafPage}${verse ? `&verse=${verse}` : ''}&print=${mushafEdition(script).id}`
        : `/reader/${chapter}${verse ? `?verse=${verse}` : ''}`;
      useReaderPosition.getState().setForLayout(layout, path);
    };
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') save();
    });
    return () => {
      sub.remove();
      save();
    };
  }, [chapter, initialVerse, visibleVerse, mushafVisibleVerse, layout, mushafPage, script]);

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
            fontScale={fontScale}
            script={script}
            showTranslation={showTranslation}
            showWordMeanings={showWordMeanings}
            showTransliteration={showTransliteration}
            recallMode={recallMode}
            pronounceOnTap={pronounceOnTap}
            tajweed={tajweed}
            translationScale={translationScale}
            readerStyle={readerStyle}
            highlightStyle={highlightStyle}
            dailyPortion={dailyPortionMark(item.verseKey)}
            fadeMs={fadeMs}
            onMarkDone={onMarkDone}
            onPlayAyah={onPlayAyah}
            onLoopAyah={onLoopAyah}
            learnerId={learnerId}
            knownLemmas={knownLemmas}
          />
    ),
    [layout, meta, chapter, showBismillah, fontScale, script, readerStyle, readerColors.text, showTranslation, showWordMeanings, showTransliteration, recallMode, pronounceOnTap, tajweed, translationScale, highlightStyle, dailyPortionMark, fadeMs, highlightedStartingVerseKey, onMarkDone, onPlayAyah, onLoopAyah, learnerId, knownLemmas],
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
      { key: 'meanings', label: 'Meanings', active: showWordMeanings, onPress: () => settings.setShowWordMeanings(!showWordMeanings) },
      { key: 'translit', label: 'Translit', active: showTransliteration, onPress: () => settings.setShowTransliteration(!showTransliteration) },
      { key: 'tajweed', label: 'Tajweed', active: canTajweed && tajweed, disabled: !canTajweed, onPress: () => settings.setTajweed(!tajweed) },
      { key: 'recall', label: 'Recall', active: recallMode, onPress: () => settings.setRecallMode(!recallMode) },
      { key: 'pronounce', label: 'Tap-to-Hear', active: pronounceOnTap, onPress: () => settings.setPronounceOnTap(!pronounceOnTap) },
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
      </ScrollView>
    );
  }, [script, readerStyle, j.outline, j.surface, j.accent, j.ink, readerColors.text, showWordMeanings, showTransliteration, tajweed, recallMode, pronounceOnTap]);

  const surahHeader = useMemo(
    () => (
      <>
        <Tip id="reader" hidden={anyPlayback} />
        <SurahHeader chapter={meta} chapterId={chapter} showBismillah={!!showBismillah} fontScale={fontScale} script={script} textColor={readerStyle === 'classic' ? undefined : readerColors.text} />
        {studyQuickBar}
      </>
    ),
    [meta, chapter, showBismillah, fontScale, script, readerStyle, readerColors.text, anyPlayback, studyQuickBar],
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
  }, [chapter, meta, prevChapterMeta, nextChapterMeta, readerStyle, readerColors.text, j.outline, j.ink, j.soft, j.buttonFill, j.buttonInk]);

  const toggleChrome = useCallback(() => setChromeOverride((hidden) => !(hidden ?? false)), []);
  const handleMushafJump = useCallback((page: number) => pagerRef.current?.goToPage(page), []);
  const handleMushafPageChange = useCallback((page: number) => {
    setMushafPage(page);
    useReaderPosition.getState().setForLayout(
      'mushaf',
      `/reader/${chapter}?page=${page}&print=${mushafEdition(script).id}`,
    );
  }, [chapter, script]);

  const jumpToVerse = useCallback((targetChapter: number, verse: number): string | null => {
    const targetMeta = chapters?.find((item) => item.id === targetChapter);
    if (!targetMeta || verse < 1 || verse > targetMeta.versesCount) return 'That ayah could not be found.';
    if (targetChapter !== chapter) {
      if (layout === 'mushaf') {
        const edition = mushafEdition(script);
        const page = pageForVerseKey(edition, `${targetChapter}:${verse}`);
        router.replace(`/reader/${targetChapter}?page=${page}&verse=${verse}&print=${edition.id}` as never);
        return null;
      }
      router.replace(`/reader/${targetChapter}?verse=${verse}` as never);
      return null;
    }
    if (layout === 'mushaf') {
      const page = pageForVerseKey(mushafEdition(script), `${chapter}:${verse}`);
      setMushafPage(page);
      handleMushafJump(page);
      return null;
    }
    firstVisible.current = verse;
    if (layout === 'freeroam') {
      setFreeroamTargetVerse(verse);
      return null;
    }
    const index = indexForKey(`${chapter}:${verse}`);
    if (index < 0) return 'The ayah is still loading. Please try again.';
    scrollToVerseIndex(index, true);
    return null;
  }, [chapters, chapter, layout, script, handleMushafJump, indexForKey, scrollToVerseIndex]);

  const stepWord = useCallback((direction: 1 | -1): string | null => {
    if (layout !== 'wordByWord') return 'Word stepping is available in Word-by-word layout.';
    if (!voiceWords.length) return 'Words are still loading. Please try again.';
    const selected = useVoiceWordSelection.getState().location;
    let index = voiceWords.findIndex((word) => word.location === selected);
    if (index >= 0) {
      index += direction;
    } else {
      const verse = visibleVerse() ?? 1;
      if (direction > 0) {
        index = voiceWords.findIndex((word) => word.verseNumber >= verse);
      } else {
        index = -1;
        for (let i = voiceWords.length - 1; i >= 0; i -= 1) {
          if (voiceWords[i]!.verseNumber <= verse) {
            index = i;
            break;
          }
        }
      }
    }
    const word = voiceWords[index];
    if (!word) {
      const targetChapter = chapter + direction;
      if (targetChapter < 1 || targetChapter > 114) return direction > 0 ? 'You are at the end of the Quran.' : 'You are at the beginning of the Quran.';
      const targetMeta = chapters?.find((item) => item.id === targetChapter);
      const targetVerse = direction > 0 ? 1 : targetMeta?.versesCount ?? 1;
      useVoiceWordSelection.getState().requestStep(direction);
      router.replace(`/reader/${targetChapter}?verse=${targetVerse}` as never);
      return null;
    }
    useVoiceWordSelection.getState().select(word.location);
    firstVisible.current = word.verseNumber;
    const verseIndex = indexForKey(word.verseKey);
    if (verseIndex >= 0) scrollToVerseIndex(verseIndex, true);
    void usePlayer.getState().playWord(word.audioUrl);
    return null;
  }, [layout, voiceWords, visibleVerse, chapter, chapters, indexForKey, scrollToVerseIndex]);

  const runVoiceCommand = useCallback((transcript: string): string | null => {
    const command = parseVoiceCommand(transcript, chapters ?? [], chapter);
    if (!command) return 'I did not recognize that command. Try one of the examples below.';
    switch (command.type) {
      case 'nextAyah':
      case 'previousAyah': {
        const current = layout === 'mushaf' ? mushafVisibleVerse() : visibleVerse();
        const verse = (current ?? initialVerse ?? 1) + (command.type === 'nextAyah' ? 1 : -1);
        const count = meta?.versesCount ?? verses.data?.length ?? 0;
        if (verse < 1) {
          if (chapter === 1) return 'You are at the beginning of the Quran.';
          const previous = chapters?.find((item) => item.id === chapter - 1);
          return jumpToVerse(chapter - 1, previous?.versesCount ?? 1);
        }
        if (verse > count) {
          if (chapter === 114) return 'You are at the end of the Quran.';
          return jumpToVerse(chapter + 1, 1);
        }
        return jumpToVerse(chapter, verse);
      }
      case 'nextWord':
        return stepWord(1);
      case 'previousWord':
        return stepWord(-1);
      case 'jumpChapter':
        return jumpToVerse(command.chapter, 1);
      case 'jumpAyah':
        return jumpToVerse(command.chapter, command.verse);
      case 'jumpJuz': {
        const juz = juzs?.find((item) => item.number === command.juz);
        if (!juz) return 'The juz list is still loading. Please try again.';
        const start = Object.entries(juz.verseMapping)
          .map(([chapterNumber, range]) => ({ chapter: Number(chapterNumber), verse: Number(range.split('-')[0]) }))
          .sort((a, b) => a.chapter - b.chapter)[0];
        return start ? jumpToVerse(start.chapter, start.verse) : 'That juz could not be found.';
      }
      case 'jumpPage': {
        const edition = mushafEdition(script);
        if (command.page > edition.pageCount) return `This print has ${edition.pageCount} pages.`;
        if (layout !== 'mushaf') {
          skipNextLayoutRestore.current = true;
          useReaderSettings.getState().setLayout('mushaf');
        }
        const targetChapter = chapterForEditionPage(edition, command.page);
        if (targetChapter !== chapter) {
          router.replace(`/reader/${targetChapter}?page=${command.page}&print=${edition.id}` as never);
          return null;
        }
        setPendingPageJump(command.page);
        return null;
      }
      case 'play':
        if (!recitation) return 'Recitation audio is not available for this surah.';
        if (usePlayer.getState().playing) return null;
        onPlayAyah(`${chapter}:${layout === 'mushaf' ? mushafVisibleVerse() ?? 1 : visibleVerse() ?? 1}`);
        return null;
      case 'pause':
        usePlayer.getState().pause();
        return null;
      case 'stop':
        usePlayer.getState().stop();
        return null;
      case 'search':
        router.push(`/search?q=${encodeURIComponent(command.query)}` as never);
        return null;
    }
  }, [chapters, chapter, layout, mushafVisibleVerse, visibleVerse, initialVerse, meta, verses.data, jumpToVerse, stepWord, juzs, script, recitation, onPlayAyah]);

  useEffect(() => {
    if (pendingPageJump === null || layout !== 'mushaf' || !pagerRef.current) return;
    const page = pendingPageJump;
    setMushafPage(page);
    handleMushafJump(page);
    useReaderPosition.getState().setForLayout(
      'mushaf',
      `/reader/${chapter}?page=${page}&print=${mushafEdition(script).id}`,
    );
    setPendingPageJump(null);
  }, [pendingPageJump, layout, chapter, script, handleMushafJump, verses.isLoading, verses.data]);
  // The Mushaf page keeps the SAME geometry whether the chrome is shown or hidden — only the
  // chrome fades. This is what keeps every page static when the widget disappears.
  const top = isMushafMode ? mushafTop : headerBottom + 8;
  // In Mushaf / Freeroam mode, mount the pager IMMEDIATELY as soon as we know which printed page to open
  // (from `initialPage` or the cached chapter `firstPage`) — never block on fetching all 286
  // verses of a long surah before rendering page 1!
  const canMountMushafImmediately = isMushafMode
    && !verses.error
    && (initialPage != null || (meta?.firstPage != null && !initialVerse));
  let body;
  if (verses.error) {
    body = (
      <View style={{ paddingTop: top }}>
        <ErrorCard error={verses.error} message={copy.errorVerses} onRetry={() => void verses.refetch()} />
      </View>
    );
  } else if (canMountMushafImmediately || (isMushafMode && !verses.isLoading && verses.data)) {
    body = (
      <MushafPager
        ref={pagerRef}
        chapter={chapter}
        meta={meta}
        verses={verses.data ?? EMPTY_VERSES}
        onPageChange={handleMushafPageChange}
        initialVerse={initialVerse}
        initialPage={initialPage}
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
  } else if (verses.isLoading || !verses.data) {
    body = (
      <View style={[styles.loading, { paddingTop: top }]}>
        <ShimmerList rows={6} rowHeight={120} gap={16} />
      </View>
    );
  } else if (layout === 'freeroam') {
    body = (
      <FreeroamReader
        verses={verses.data}
        script={script}
        tajweed={tajweed}
        fontScale={fontScale}
        readerStyle={readerStyle}
        highlightStyle={highlightStyle}
        playingVerseKey={playingVerseKey}
        startingVerseKey={highlightedStartingVerseKey}
        initialVerse={initialVerse}
        top={top}
        bottom={insets.bottom + BOTTOM_CLEARANCE}
        header={surahHeader}
        footer={surahFooter}
        onVersePress={(v) => onPlayAyah(v.verseKey)}
        scrollToVerse={freeroamTargetVerse}
        onVisibleVerseChange={(verse) => { firstVisible.current = verse; }}
        onScrollBeginDrag={onScrollBeginDrag}
        onScrollEndDrag={onScrollEndDrag}
        onMomentumScrollEnd={onMomentumScrollEnd}
        onScroll={onScroll}
      />
    );
  } else {
    body = (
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
  }

  return (
    <View testID="reader-root" style={[styles.root, { backgroundColor: isMushafMode ? mushafStyle.page : readerBackground(readerStyle, j.bg, readerColors.background) }]}>
      {keepScreenOn && <KeepReaderScreenAwake />}
      <StatusBar
        hidden={chromeHidden}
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
      <Animated.View
        testID="reader-header-chrome"
        pointerEvents={chromeHidden ? 'none' : 'box-none'}
        style={swift
          ? styles.headerChrome
          : [styles.headerChrome, { opacity: headerMotion.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ translateY: headerMotion.interpolate({ inputRange: [0, 1], outputRange: [0, -72] }) }] }]}
      >
        <Header
          chapter={chapter}
          meta={meta}
          onClose={close}
          onTafsir={openTafsir}
          onVoice={() => setVoiceVisible(true)}
          portion={inChapter.length > 0 && portion ? `${portion.done.length}/${portion.total}` : undefined}
          mushafSubtitle={mushafSubtitle}
          {...(swift ? { revealed: !chromeHidden } : {})}
        />
      </Animated.View>
      {sessionBar && (
        <View style={[styles.sessionBar, { top: insets.top + HEADER_HEIGHT }]}>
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
            onVoice={() => setVoiceVisible(true)}
          />
        </View>
      )}
      {!isMushafMode && showReturnToPlaying && (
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
      {layout !== 'mushaf' && (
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
      {voiceVisible && (
        <VoiceCommandSheet
          onClose={() => setVoiceVisible(false)}
          onCommand={runVoiceCommand}
        />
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
