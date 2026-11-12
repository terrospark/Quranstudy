import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { FlashList, type ListRenderItem } from '@shopify/flash-list';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useActiveLearnerId, useChapters, useMarkDone, useVerses, useWird } from '../../api/queries';
import type { Verse } from '../../api/types';
import { usePlayer } from '../../audio/player';
import { haptics } from '../../haptics';
import { setVisibleVerseSource, usePlayRange } from '../../state/playRange';
import { markReaderMounted, useReaderPosition } from '../../state/readerPosition';
import { HIGHLIGHT_MS } from '../../theme/motion';
import { useJariya } from '../../theme/theme';
import { useA11y } from '../../ui/a11y';
import { ErrorCard } from '../../ui/ErrorCard';
import { Glass } from '../../ui/Glass';
import { ShimmerList } from '../../ui/Shimmer';
import { Icon } from '../../ui/icons';
import { SESSION_BAR_HEIGHT, SessionBar, useSessionBarVisible } from '../session/SessionBar';
import { PillBar } from './PillBar';
import { useReaderSettings } from './readerSettings';
import { useAutoScroll } from './useAutoScroll';
import { useReadingTimer } from './useReadingTimer';
import { VerseTile, type WirdMark } from './VerseTile';

/** Shown above surahs whose first ayah is not the basmala itself (not part of the ayah text). */
const BISMILLAH = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ';
const HEADER_HEIGHT = 44;
const PILL_CLEARANCE = 120;

interface Props {
  chapter: number;
  /** Ayah number to open at (from a juz row or a bookmark). */
  initialVerse?: number;
}

const keyOf = (v: Verse) => v.verseKey;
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
  const fontScale = useReaderSettings((s) => s.fontScale);
  const showTranslation = useReaderSettings((s) => s.showTranslation);
  const translationId = useReaderSettings((s) => s.translationId);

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
  const { list, onScrollBeginDrag } = useAutoScroll<Verse>(chapter, keys, headerBottom);

  // Open at the requested ayah. The list mounts only once the verses are in, so this is right
  // on its first render and the list never shows ayah 1 first.
  const initialIndex = useMemo(
    () => (initialVerse && verses.data ? verses.data.findIndex((v) => v.verseNumber === initialVerse) : -1),
    [initialVerse, verses.data],
  );

  const firstVisible = useRef<number | null>(null);
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: { item: Verse }[] }) => {
    // Nothing over the threshold (inside a very tall ayah): keep the last ayah seen.
    if (viewableItems.length > 0) firstVisible.current = viewableItems[0].item.verseNumber;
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

  const inChapter = (portion?.keys ?? []).filter((k) => k.startsWith(`${chapter}:`));
  const wirdMark = useCallback(
    (key: string): WirdMark =>
      !portion?.keys.includes(key) ? 'none' : portion.done.includes(key) ? 'done' : 'todo',
    [portion],
  );

  const fadeMs = reduceMotion ? 0 : HIGHLIGHT_MS;
  const renderItem = useCallback<ListRenderItem<Verse>>(
    ({ item }) => (
      <VerseTile
        verse={item}
        fontScale={fontScale}
        showTranslation={showTranslation}
        wird={wirdMark(item.verseKey)}
        fadeMs={fadeMs}
        onMarkDone={onMarkDone}
        learnerId={learnerId}
      />
    ),
    [fontScale, showTranslation, wirdMark, fadeMs, onMarkDone, learnerId],
  );

  const bismillah = useMemo(
    () =>
      showBismillah ? (
        <Text style={[styles.bismillah, { color: j.ink, fontSize: 27 * fontScale, lineHeight: 27 * fontScale * 2.1 }]}>
          {BISMILLAH}
        </Text>
      ) : undefined,
    [showBismillah, j.ink, fontScale],
  );

  const top = headerBottom + 8;
  let body;
  if (verses.error) {
    body = (
      <View style={{ paddingTop: top }}>
        <ErrorCard error={verses.error} onRetry={() => void verses.refetch()} />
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
        data={verses.data}
        extraData={renderItem}
        keyExtractor={keyOf}
        renderItem={renderItem}
        initialScrollIndex={initialIndex > 0 ? initialIndex : undefined}
        // FlashList puts the item at the top and adds viewOffset: negative clears the header.
        initialScrollIndexParams={{ viewOffset: -top }}
        onScrollBeginDrag={onScrollBeginDrag}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={VIEWABILITY}
        contentContainerStyle={{ paddingTop: top, paddingBottom: insets.bottom + PILL_CLEARANCE }}
        ListHeaderComponent={bismillah}
      />
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: j.bg }]}>
      {body}
      <Glass kind="chrome" strength="bar" radius={0} style={[styles.header, { paddingTop: insets.top, height: insets.top + HEADER_HEIGHT }]}>
        <View style={styles.side}>
          {inChapter.length > 0 && portion && (
            <View
              accessible
              accessibilityLabel={`Today’s portion: ${portion.done.length} of ${portion.total} ayahs`}
              style={[styles.chip, { borderColor: j.outline }]}
            >
              <Text maxFontSizeMultiplier={1.3} style={[styles.chipText, { color: j.ink }]}>
                {`${portion.done.length}/${portion.total}`}
              </Text>
            </View>
          )}
        </View>
        <Text
          accessibilityRole="header"
          accessibilityLabel={meta?.nameSimple ?? `Surah ${chapter}`}
          maxFontSizeMultiplier={1.3}
          numberOfLines={1}
          style={[styles.title, noMeta && styles.titleLatin, { color: j.ink }]}
        >
          {meta?.nameArabic ?? (noMeta ? `Surah ${chapter}` : '')}
        </Text>
        <View style={[styles.side, styles.sideEnd]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => router.push('/reader/settings')} style={styles.headerButton}>
            <Icon name="settings" color={j.soft} size={20} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={close} style={styles.headerButton}>
            <Icon name="close" color={j.soft} size={20} />
          </Pressable>
        </View>
      </Glass>
      {sessionBar && (
        <View style={[styles.sessionBar, { top: insets.top + HEADER_HEIGHT }]}>
          <SessionBar step="read" />
        </View>
      )}
      <View pointerEvents="box-none" style={[styles.pill, { bottom: insets.bottom + 16 }]}>
        <PillBar chapter={chapter} visibleVerse={visibleVerse} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  loading: { paddingHorizontal: 20 },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    borderTopWidth: 0,
    borderLeftWidth: 0,
    borderRightWidth: 0,
  },
  side: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 },
  sideEnd: { justifyContent: 'flex-end' },
  title: { flex: 2, textAlign: 'center', fontFamily: 'NotoKufiArabic-SemiBold', fontSize: 18, writingDirection: 'rtl' },
  titleLatin: { fontFamily: 'Inter-SemiBold', fontSize: 17, writingDirection: 'ltr' },
  chip: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 10, minHeight: 28, justifyContent: 'center' },
  chipText: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  bismillah: { fontFamily: 'AmiriQuran', textAlign: 'center', writingDirection: 'rtl', paddingVertical: 16 },
  pill: { position: 'absolute', left: 0, right: 0, height: 64 },
  sessionBar: { position: 'absolute', left: 0, right: 0 },
});
