import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { FlashList, type ListRenderItem } from '@shopify/flash-list';
import { AccessibilityInfo, Animated, AppState, Pressable, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useActiveLearnerId, useChapters, useMarkDone, useVerses, useWird } from '../../api/queries';
import { useKnownWords } from '../../api/vocab';
import type { Verse } from '../../api/types';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { setVisibleVerseSource, usePlayRange } from '../../state/playRange';
import { markReaderMounted, useReaderPosition } from '../../state/readerPosition';
import { HIGHLIGHT_MS } from '../../theme/motion';
import { useJariya } from '../../theme/theme';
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
import { AudioPillSwift } from './swift/AudioPillSwift';
import { ReaderHeaderSwift } from './swift/ReaderHeaderSwift';
import { ReaderToolbarSwift } from './swift/ReaderToolbarSwift';
import { swiftUIScreens } from '../../ui/swift/available';
import { useAutoScroll } from './useAutoScroll';
import { useCollapsingBar } from './useCollapsingBar';
import { useReadingTimer } from './useReadingTimer';
import { VerseTile, type WirdMark } from './VerseTile';
import { groupMushafLines, MushafLine, MushafPageLayoutProvider, MushafPageSeparator, type MushafItem } from './MushafLines';
import { MadinahPager } from './MadinahPager';

const NO_CHAPTERS: readonly never[] = [];
const PILL_HEIGHT = 56;
/** Room under the text for the player (56), the toolbar (64), their gaps and the margin. */
const BOTTOM_CLEARANCE = 56 + 8 + 64 + 16 + 24;

interface Props {
  chapter: number;
  /** Ayah number to open at (from a juz row or a bookmark). */
  initialVerse?: number;
}

type ReaderListItem = Verse | MushafItem;
const readerItemKey = (item: ReaderListItem) => ('type' in item ? item.key : item.verseKey);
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

export function ReaderScreen({ chapter, initialVerse }: Props) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const { reduceMotion } = useA11y();
  const [screenReaderEnabled, setScreenReaderEnabled] = useState(true);
  const [chromeHidden, setChromeHidden] = useState(false);
  const headerMotion = useRef(new Animated.Value(0)).current;
  const toolbarMotion = useRef(new Animated.Value(0)).current;
  const fontScale = useReaderSettings((s) => s.fontScale);
  const script = useReaderSettings((s) => s.script);
  const showTranslation = useReaderSettings((s) => s.showTranslation);
  const showWordMeanings = useReaderSettings((s) => s.showWordMeanings);
  const tajweed = useReaderSettings((s) => s.tajweed);
  const translationScale = useReaderSettings((s) => s.translationScale);
  const translationId = useReaderSettings((s) => s.translationId);
  const readerStyle = useReaderSettings((s) => s.readerStyle);
  const keepScreenOn = useReaderSettings((s) => s.keepScreenOn);
  const layout = useReaderSettings((s) => s.layout);
  const edition = useReaderSettings((s) => s.edition);
  const highlightStyle = useReaderSettings((s) => s.highlightStyle);
  const readerColors = readingStyleColors(readerStyle, j);

  const { data: chapters, error: chaptersError } = useChapters();
  const meta = chapters?.find((c) => c.id === chapter);
  // Without the chapter list, fall back to a plain title and the usual basmala rule.
  const noMeta = !meta && !!chaptersError;
  const showBismillah = meta ? meta.bismillahPre : noMeta && chapter !== 1 && chapter !== 9;
  const verses = useVerses(chapter, translationId);
  const lastPageNumber = useReaderPosition((s) => s.lastPageNumber);
  const setLastPage = useReaderPosition((s) => s.setLastPage);
  const pageJumpRequest = useReaderPosition((s) => s.pageJumpRequest);
  const clearPageJumpRequest = useReaderPosition((s) => s.clearPageJumpRequest);
  const playerChapter = usePlayer((s) => s.chapter);
  const playerVerseKey = usePlayer((s) => s.verseKey);
  const playerVerses = useVerses(playerChapter ?? chapter, translationId);
  const learnerId = useActiveLearnerId();
  const knownWords = useKnownWords(learnerId, chapter);
  const knownLemmas = useMemo(() => new Set(knownWords.data?.lemmas ?? []), [knownWords.data]);
  const portion = useWird(learnerId).data?.portion ?? null;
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

  // While this reader is open it saves its own place; the player follows the recitation only after.
  useEffect(() => markReaderMounted(chapter), [chapter]);
  // The sheet's Play choice belongs to this chapter; opening another surah drops it.
  useEffect(() => usePlayRange.getState().enterChapter(chapter), [chapter]);

  // Keep a bookmarked ayah (`?verse=`) in the stored path rather than overwrite it.
  useEffect(() => {
    useReaderPosition.getState().set(`/reader/${chapter}${initialVerse ? `?verse=${initialVerse}` : ''}`);
  }, [chapter, initialVerse]);

  // During a guided session a bar sits under the header, so the text starts below both.
  const sessionBar = useSessionBarVisible('read');
  const headerBottom = insets.top + HEADER_HEIGHT + (sessionBar ? SESSION_BAR_HEIGHT : 0);
  const keys = useMemo(() => verses.data?.map((v) => v.verseKey), [verses.data]);
  // The text is read in the band between the header and the bottom controls; it follows the
  // recitation inside that band (open controls: player 56 + gap 8 + toolbar 64 + margin 16).
  const bottomInset = insets.bottom + 16 + 56 + 8 + 64;
  const mushafItems = useMemo(() => groupMushafLines(verses.data ?? [], script), [verses.data, script]);
  const itemIndexByVerse = useMemo(() => {
    const indices = new Map<string, number>();
    if (layout === 'mushaf') {
      mushafItems.forEach((item, index) => {
        if (item.type === 'line') item.verseKeys.forEach((key) => indices.set(key, index));
      });
    } else {
      (keys ?? []).forEach((key, index) => indices.set(key, index));
    }
    return indices;
  }, [layout, mushafItems, keys]);
  const indexForKey = useCallback((key: string) => itemIndexByVerse.get(key) ?? -1, [itemIndexByVerse]);
  const follow = useAutoScroll<ReaderListItem>(chapter, keys, headerBottom, bottomInset, indexForKey);
  const { list, onScrollBeginDrag: followPause, onScroll: followScroll } = follow;
  // The controls fold away while the recitation plays and while the reader scrolls the text down,
  // and return on pause, on the way up, and on a tap.
  const playing = usePlayer((s) => s.chapter === chapter && s.playing);
  const isPlaying = usePlayer((s) => s.playing);
  const anyPlayback = usePlayer((s) => s.playing);
  const playbackControlsNeeded = usePlayer((s) => s.chapter !== null && (s.verseKey !== null || s.loading || s.playing));
  const bar = useCollapsingBar(playing);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isScreenReaderEnabled().then((enabled) => {
      if (alive) {
        setScreenReaderEnabled(enabled);
        if (enabled) setChromeHidden(false);
      }
    });
    const subscription = AccessibilityInfo.addEventListener('screenReaderChanged', (enabled) => {
      setScreenReaderEnabled(enabled);
      if (enabled) setChromeHidden(false);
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
    setChromeHidden(false);
    return () => setChromeHidden(false);
  }, []));
  const { onScrollBeginDrag: barBeginDrag, onScroll: barScroll } = bar;
  const onScrollBeginDrag = useCallback(() => {
    followPause();
    barBeginDrag();
    if (!screenReaderEnabled) setChromeHidden(true);
  }, [followPause, barBeginDrag, screenReaderEnabled]);
  const expandAll = useCallback(() => {
    bar.expand();
    setChromeHidden(false);
  }, [bar.expand]);
  const toggleChrome = useCallback(() => {
    if (screenReaderEnabled) return;
    setChromeHidden((hidden) => !hidden);
  }, [screenReaderEnabled]);
  // Scrolling back up (or reaching the top) brings the bars back.
  const barCollapsed = bar.collapsed;
  useEffect(() => {
    if (!barCollapsed) setChromeHidden(false);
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
    const key = `${chapter}:${initialVerse}`;
    return layout === 'mushaf'
      ? itemIndexByVerse.get(key) ?? -1
      : verses.data.findIndex((v) => v.verseNumber === initialVerse);
  }, [chapter, initialVerse, verses.data, layout, itemIndexByVerse]);

  const firstVisible = useRef<number | null>(null);
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: { item: ReaderListItem }[] }) => {
    // Nothing over the threshold (inside a very tall ayah): keep the last ayah seen.
    const first = viewableItems.find(({ item }) => !('type' in item) || item.type === 'line')?.item;
    if (first) firstVisible.current = 'type' in first ? (first.type === 'line' ? first.firstVerseNumber : firstVisible.current) : first.verseNumber;
  }, []);
  // Before the list reports (its first 250 ms), the ayah the reader opened at stands in.
  const visibleVerse = useCallback(() => firstVisible.current ?? initialVerse ?? null, [initialVerse]);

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

  // The ayah reciting in this surah, else the one at the top of the screen.
  const openTafsir = useCallback(() => {
    const { chapter: playingChapter, verseKey } = usePlayer.getState();
    const key = playingChapter === chapter && verseKey ? verseKey : `${chapter}:${visibleVerse() ?? 1}`;
    router.push(`/reader/tafsir?key=${key}` as never);
  }, [chapter, visibleVerse]);

  const inChapter = (portion?.keys ?? []).filter((k) => k.startsWith(`${chapter}:`));
  const wirdMark = useCallback(
    (key: string): WirdMark =>
      !portion?.keys.includes(key) ? 'none' : portion.done.includes(key) ? 'done' : 'todo',
    [portion],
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
          ? <MushafLine item={item} fontScale={fontScale} script={script} tajweed={tajweed} readerStyle={readerStyle} highlightStyle={highlightStyle} fadeMs={fadeMs} />
          : <MushafPageSeparator pageNumber={item.pageNumber} />
        : <VerseTile
            verse={item}
            fontScale={fontScale}
            script={script}
            showTranslation={showTranslation}
            showWordMeanings={showWordMeanings}
            tajweed={tajweed}
            translationScale={translationScale}
            readerStyle={readerStyle}
            highlightStyle={highlightStyle}
            wird={wirdMark(item.verseKey)}
            fadeMs={fadeMs}
            onMarkDone={onMarkDone}
            learnerId={learnerId}
            knownLemmas={knownLemmas}
          />
    ),
    [fontScale, script, showTranslation, showWordMeanings, tajweed, translationScale, readerStyle, highlightStyle, wirdMark, fadeMs, onMarkDone, learnerId, knownLemmas],
  );

  const surahHeader = useMemo(
    () => <><Tip id="reader" hidden={anyPlayback} /><SurahHeader chapter={meta} chapterId={chapter} showBismillah={!!showBismillah} fontScale={fontScale} script={script} textColor={readerStyle === 'classic' ? undefined : readerColors.text} /></>,
    [meta, chapter, showBismillah, fontScale, script, readerStyle, readerColors.text, anyPlayback],
  );

  const top = headerBottom + 8;
  let body;
  if (verses.error && !(layout === 'mushaf' && edition === 'madinah-print')) {
    body = (
      <View style={{ paddingTop: top }}>
        <ErrorCard error={verses.error} message={copy.errorVerses} onRetry={() => void verses.refetch()} />
      </View>
    );
  } else if (layout === 'mushaf' && edition === 'madinah-print') {
    const versePage = initialVerse
      ? verses.data?.find((verse) => verse.verseNumber === initialVerse)?.pageNumber
      : undefined;
    const initialPage = versePage ?? lastPageNumber ?? meta?.firstPage ?? 1;
    const playingPage = playerVerseKey
      ? playerVerses.data?.find((verse) => verse.verseKey === playerVerseKey)?.pageNumber ?? null
      : null;
    body = (
      <MadinahPager
        key={`madinah-${chapter}`}
        initialPage={initialPage}
        requestedPage={pageJumpRequest}
        clearPageJumpRequest={clearPageJumpRequest}
        chapters={chapters ?? NO_CHAPTERS}
        playingPage={playingPage}
        isPlaying={isPlaying}
        chromeHidden={chromeHidden}
        pageChanged={setLastPage}
        toggleChrome={toggleChrome}
      />
    );
  } else if (verses.isLoading || !verses.data) {
    body = (
      <View style={[styles.loading, { paddingTop: top }]}>
        <ShimmerList rows={6} rowHeight={120} gap={16} />
      </View>
    );
  } else {
    body = (
      <MushafPageLayoutProvider
        key={chapter}
        fontScale={fontScale}
        script={script}
        tajweed={tajweed}
        items={layout === 'mushaf' ? mushafItems : []}
      >
        <FlashList
          ref={list}
          testID="reader-list"
          data={(layout === 'mushaf' ? mushafItems : verses.data) as ReaderListItem[]}
          extraData={renderItem}
          keyExtractor={readerItemKey}
          renderItem={renderItem}
          initialScrollIndex={initialIndex > 0 ? initialIndex : undefined}
          // FlashList puts the item at the top and adds viewOffset: negative clears the header.
          initialScrollIndexParams={{ viewOffset: -top }}
          onScrollBeginDrag={onScrollBeginDrag}
          onScrollEndDrag={onScrollEndDrag}
          onMomentumScrollEnd={onMomentumScrollEnd}
          onScroll={onScroll}
          scrollEventThrottle={32}
          drawDistance={900}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={VIEWABILITY}
          contentContainerStyle={{ paddingTop: top, paddingBottom: insets.bottom + BOTTOM_CLEARANCE }}
          ListHeaderComponent={surahHeader}
        />
      </MushafPageLayoutProvider>
    );
  }

  return (
    <View testID="reader-root" style={[styles.root, { backgroundColor: readerBackground(readerStyle, j.bg, readerColors.background) }]}>
      {keepScreenOn && <KeepReaderScreenAwake />}
      <StatusBar hidden={chromeHidden} animated={!reduceMotion} />
      <Pressable testID="reader-page-background" accessible={false} style={styles.readerBody}>
        {body}
      </Pressable>
      <Animated.View
        testID="reader-header-chrome"
        pointerEvents={chromeHidden ? 'none' : 'box-none'}
        style={[styles.headerChrome, { opacity: headerMotion.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ translateY: headerMotion.interpolate({ inputRange: [0, 1], outputRange: [0, -72] }) }] }]}
      >
        <Header
          chapter={chapter}
          meta={meta}
          onClose={close}
          onTafsir={layout === 'mushaf' ? undefined : openTafsir}
          portion={inChapter.length > 0 && portion ? `${portion.done.length}/${portion.total}` : undefined}
        />
      </Animated.View>
      {sessionBar && (
        <View style={[styles.sessionBar, { top: insets.top + HEADER_HEIGHT }]}>
          <SessionBar step="read" />
        </View>
      )}
      <View
        testID="reader-bottom-stack"
        pointerEvents="box-none"
        style={[styles.bottom, { bottom: insets.bottom + 16 }, bar.collapsed ? styles.bottomCollapsed : styles.bottomOpen]}
      >
        <Animated.View pointerEvents={chromeHidden && !playbackControlsNeeded ? 'none' : 'box-none'} style={[bar.collapsed ? undefined : styles.audioPill, { opacity: chromeHidden && !playbackControlsNeeded ? 0 : 1 }]}>
          <Pill chapter={chapter} visibleVerse={visibleVerse} collapsed={bar.collapsed} />
        </Animated.View>
        <Animated.View
          testID="reader-toolbar-chrome"
          pointerEvents={chromeHidden && !bar.collapsed ? 'none' : 'auto'}
          style={{ opacity: bar.collapsed ? 1 : toolbarMotion.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ translateY: toolbarMotion.interpolate({ inputRange: [0, 1], outputRange: [0, 72] }) }] }}
        >
          <Toolbar chapter={chapter} visibleVerse={visibleVerse} collapsed={bar.collapsed} onExpand={expandAll} />
        </Animated.View>
      </View>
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
  sessionBar: { position: 'absolute', left: 0, right: 0 },
});
