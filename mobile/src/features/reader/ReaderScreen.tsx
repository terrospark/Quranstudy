import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlashList, type ListRenderItem } from '@shopify/flash-list';
import { AccessibilityInfo, Animated, AppState, Pressable, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useActiveLearnerId, useChapters, useMarkDone, useVerses, useWird } from '../../api/queries';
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
import { HEADER_HEIGHT, ReaderHeader } from './ReaderHeader';
import { ReaderPlaybackBar } from './ReaderPlaybackBar';
import { SurahHeader } from './SurahHeader';
import { useReaderSettings } from './readerSettings';
import { ReaderHeaderSwift } from './swift/ReaderHeaderSwift';
import { ReaderPlaybackBarSwift } from './swift/ReaderPlaybackBarSwift';
import { swiftUIScreens } from '../../ui/swift/available';
import { useAutoScroll } from './useAutoScroll';
import { useCollapsingBar } from './useCollapsingBar';
import { useReadingTimer } from './useReadingTimer';
import { VerseTile, type WirdMark } from './VerseTile';
import { groupMushafLines, MushafLine, MushafPageSeparator, type MushafItem } from './MushafLines';

const PLAYBACK_BAR_HEIGHT = 68;
/** Room under the text for the single playback bar and its bottom margin. */
const BOTTOM_CLEARANCE = PLAYBACK_BAR_HEIGHT + 16 + 24;

interface Props {
  chapter: number;
  /** Ayah number to open at (from a juz row or a bookmark). */
  initialVerse?: number;
}

type ReaderListItem = Verse | MushafItem;
const readerItemKey = (item: ReaderListItem) => ('type' in item ? item.key : item.verseKey);
/**
 * An ayah counts as on screen once a fifth of it shows, so a sliver left under the floating
   * header is not "the first ayah" for bookmarks, the saved place or playback. A fifth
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
  const highlightStyle = useReaderSettings((s) => s.highlightStyle);
  const readerColors = readingStyleColors(readerStyle, j);

  const { data: chapters, error: chaptersError } = useChapters();
  const meta = chapters?.find((c) => c.id === chapter);
  // Without the chapter list, fall back to a plain title and the usual basmala rule.
  const noMeta = !meta && !!chaptersError;
  const showBismillah = meta ? meta.bismillahPre : noMeta && chapter !== 1 && chapter !== 9;
  const verses = useVerses(chapter, translationId);
  const learnerId = useActiveLearnerId();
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
  // The text is read in the band between the header and the single bottom playback bar.
  const bottomInset = insets.bottom + 16 + PLAYBACK_BAR_HEIGHT + 8;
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
  // Keep the existing reader behavior: fold the bottom bar while playing or scrolling down.
  const anyPlayback = usePlayer((s) => s.playing);
  const bar = useCollapsingBar(anyPlayback);
  const onScrollBeginDrag = useCallback(() => {
    followPause();
    bar.onScrollBeginDrag();
  }, [followPause, bar.onScrollBeginDrag]);
  const onScrollEndDrag = useCallback(
    (event: Parameters<typeof bar.onScrollEndDrag>[0]) => {
      follow.onScrollEndDrag();
      bar.onScrollEndDrag(event);
    },
    [follow.onScrollEndDrag, bar.onScrollEndDrag],
  );
  const onMomentumScrollEnd = useCallback(() => {
    follow.onMomentumScrollEnd();
    bar.onMomentumScrollEnd();
  }, [follow.onMomentumScrollEnd, bar.onMomentumScrollEnd]);
  const onScroll = useCallback(
    (event: Parameters<typeof bar.onScroll>[0]) => {
      followScroll(event);
      bar.onScroll(event);
    },
    [followScroll, bar.onScroll],
  );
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
  const toggleChrome = useCallback(() => {
    if (screenReaderEnabled) return;
    if (chromeHidden) bar.expand();
    setChromeHidden(!chromeHidden);
  }, [screenReaderEnabled, chromeHidden, bar.expand]);
  useFocusEffect(useCallback(() => {
    setChromeHidden(false);
    return () => setChromeHidden(false);
  }, []));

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

  const wirdMark = useCallback(
    (key: string): WirdMark =>
      !portion?.keys.includes(key) ? 'none' : portion.done.includes(key) ? 'done' : 'todo',
    [portion],
  );

  // SwiftUI chrome on iOS (Reader spec §3); the React Native chrome everywhere else.
  const swift = swiftUIScreens();
  const Header = swift ? ReaderHeaderSwift : ReaderHeader;
  const PlaybackBar = swift ? ReaderPlaybackBarSwift : ReaderPlaybackBar;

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
          />
    ),
    [fontScale, script, showTranslation, showWordMeanings, tajweed, translationScale, readerStyle, highlightStyle, wirdMark, fadeMs, onMarkDone, learnerId],
  );

  const surahHeader = useMemo(
    () => <><Tip id="reader" hidden={anyPlayback} /><SurahHeader chapter={meta} chapterId={chapter} showBismillah={!!showBismillah} fontScale={fontScale} script={script} textColor={readerStyle === 'classic' ? undefined : readerColors.text} /></>,
    [meta, chapter, showBismillah, fontScale, script, readerStyle, readerColors.text, anyPlayback],
  );

  const top = headerBottom + 8;
  let body;
  if (verses.error) {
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
    body = (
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
        scrollEventThrottle={16}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={VIEWABILITY}
        contentContainerStyle={{ paddingTop: top, paddingBottom: insets.bottom + BOTTOM_CLEARANCE }}
        ListHeaderComponent={surahHeader}
      />
    );
  }

  return (
    <View testID="reader-root" style={[styles.root, { backgroundColor: readerBackground(readerStyle, j.bg, readerColors.background) }]}>
      {keepScreenOn && <KeepReaderScreenAwake />}
      <StatusBar hidden={chromeHidden} animated={!reduceMotion} />
      <Pressable testID="reader-page-background" accessible={false} onPress={toggleChrome} style={styles.readerBody}>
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
          visibleVerse={visibleVerse}
          onTafsir={openTafsir}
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
        style={[styles.bottom, { bottom: insets.bottom + 16 }, bar.collapsed ? styles.bottomCollapsed : styles.bottomExpanded]}
      >
        <Animated.View
          testID="reader-playback-chrome"
          pointerEvents={chromeHidden ? 'none' : 'auto'}
          style={{ opacity: toolbarMotion.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ translateY: toolbarMotion.interpolate({ inputRange: [0, 1], outputRange: [0, 72] }) }] }}
        >
          <PlaybackBar chapter={chapter} visibleVerse={visibleVerse} collapsed={bar.collapsed} onExpand={bar.expand} />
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
  bottom: { position: 'absolute', left: 12, right: 12 },
  bottomExpanded: { alignItems: 'stretch' },
  bottomCollapsed: { alignItems: 'flex-end' },
  sessionBar: { position: 'absolute', left: 0, right: 0 },
});
