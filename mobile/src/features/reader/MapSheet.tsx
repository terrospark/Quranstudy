import { router } from '../../navigation/router';
import { memo, useEffect, useRef } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { Chapter } from '../../api/types';
import { copy } from '../../copy';
import { t } from '../../i18n/store';
import { haptics } from '../../haptics';
import { useBookmarks } from '../../state/bookmarks';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { AccessibleTextInput as TextInput } from '../../ui/AccessibleTextInput';
import { ErrorCard } from '../../ui/ErrorCard';
import { Glass } from '../../ui/Glass';
import { Icon } from '../../ui/icons';
import { ShimmerList } from '../../ui/Shimmer';
import { PLACES, goFromSheet, usePlaySurah, useSurahChooser, type SurahChooser } from './surahChooser';
import { surahChooserText as text } from './surahChooserText';
import { SURAH_NAME_FONT, surahNameGlyph } from './surahNameGlyph';
import { pageText } from './text/page';
import { readerWords } from './text/readerWords';

/** The surah's number inside an eight-point star: two squares, one turned 45 degrees. */
function StarBadge({ n }: { n: number }) {
  const j = useJariya();
  return (
    <View style={styles.badge}>
      <View style={[styles.star, { borderColor: j.gold }]} />
      <View style={[styles.star, styles.starTurned, { borderColor: j.gold }]} />
      <Text maxFontSizeMultiplier={1.2} style={[styles.badgeText, { color: j.accent }]}>{n}</Text>
    </View>
  );
}

const SurahRow = memo(function SurahRow({ c, current, picked, onPick }: { c: Chapter; current: boolean; picked: boolean; onPick: (id: number) => void }) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={text.rowLabel(c.id, c.nameSimple, c.translatedName, c.versesCount, c.firstPage, current)}
      accessibilityState={{ selected: picked }}
      onPress={() => onPick(c.id)}
      style={[styles.row, current && { backgroundColor: j.tintFill }, { borderColor: picked ? j.accent : 'transparent' }]}
    >
      <StarBadge n={c.id} />
      <View style={styles.names}>
        <Text numberOfLines={1} style={[styles.rowTitle, { color: j.ink }]}>{c.nameSimple}</Text>
        <Text numberOfLines={1} style={[styles.rowSub, { color: j.muted }]}>{text.rowSub(c.translatedName, c.versesCount)}</Text>
      </View>
      <Text accessibilityElementsHidden importantForAccessibility="no" accessibilityLanguage="ar" numberOfLines={1} style={[styles.glyph, { color: j.ink }]}>
        {surahNameGlyph(c.id)}
      </Text>
    </Pressable>
  );
});

function NowReading({ w, now }: { w: SurahChooser; now: Chapter }) {
  const j = useJariya();
  const play = usePlaySurah(now.id);
  return (
    <View testID="now-reading" style={[styles.now, { borderColor: j.cardBorder, backgroundColor: j.surface }]}>
      <View style={styles.nowTop}>
        <View style={styles.names}>
          <Text style={[styles.caps, { color: j.accent }]}>{text.nowReading}</Text>
          <Text numberOfLines={1} style={[styles.nowName, { color: j.ink }]}>{now.nameSimple}</Text>
          <Text numberOfLines={1} style={[styles.rowSub, { color: j.muted }]}>{text.nowSub(w.nowAyah, now.versesCount, now.translatedName)}</Text>
        </View>
        <Text accessibilityElementsHidden importantForAccessibility="no" accessibilityLanguage="ar" numberOfLines={1} style={[styles.glyph, styles.nowGlyph, { color: j.ink }]}>
          {surahNameGlyph(now.id)}
        </Text>
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={text.progress}
        accessibilityValue={{ min: 0, max: 100, now: Math.round(w.nowProgress * 100) }}
        style={[styles.track, { backgroundColor: j.cardBorder }]}
      >
        <View style={[styles.fill, { backgroundColor: j.accent, width: `${Math.max(Math.round(w.nowProgress * 100), 2)}%` }]} />
      </View>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={text.play}
          accessibilityState={{ disabled: play.disabled }}
          disabled={play.disabled}
          onPress={play.play}
          style={[styles.action, styles.actionWide, { backgroundColor: j.buttonFill }]}
        >
          <Icon name="play" color={j.buttonInk} size={14} />
          <Text numberOfLines={1} style={[styles.actionText, { color: j.buttonInk }]}>{text.play}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={text.about} onPress={w.about} style={[styles.action, styles.actionWide, styles.actionEdge, { borderColor: j.cardBorder }]}>
          <Text numberOfLines={1} style={[styles.actionText, { color: j.ink }]}>{text.about}</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Saved bookmarks kept from the old sheet (not on the board): a row closes the sheet and moves the reader there. */
function SavedBookmarks({ chapters }: { chapters: readonly Chapter[] }) {
  const j = useJariya();
  const bookmarks = useBookmarks((s) => s.items);
  const removeBookmark = useBookmarks((s) => s.removeBookmark);
  if (bookmarks.length === 0) return null;
  return (
    <Glass testID="saved-bookmarks-section" style={[styles.bookmarksCard, { borderColor: j.glassEdge }]}>
      <View style={styles.bookmarksHeader}>
        <Icon name="bookmark" color={j.accent} size={15} />
        <Text style={[styles.bookmarksTitle, { color: j.muted }]}>{readerWords('savedBookmarks')}</Text>
      </View>
      {bookmarks.slice(0, 6).map((b, idx) => {
        const ch = chapters.find((c) => c.id === b.chapter);
        const title = ch ? readerWords('placeInSurah', { name: ch.nameSimple, n: b.verse }) : t('tafsirAyah', { key: b.verseKey });
        const sub = b.pageNumber ? pageText.pageLabel(b.pageNumber) : copy.surahNumber(b.chapter);
        const path = b.pageNumber ? `/reader/${b.chapter}?page=${b.pageNumber}&verse=${b.verse}` : `/reader/${b.chapter}?verse=${b.verse}`;
        return (
          <View key={b.verseKey} style={[styles.bookmarkRow, idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: j.outline }]}>
            <Pressable accessibilityRole="button" accessibilityLabel={readerWords('savedBookmark', { place: title })} onPress={() => goFromSheet(path)} style={styles.bookmarkMain}>
              <Text style={[styles.bookmarkName, { color: j.ink }]}>{title}</Text>
              <Text style={[styles.bookmarkSub, { color: j.muted }]}>{sub}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={readerWords('removeBookmark', { key: b.verseKey })}
              onPress={() => {
                void haptics.select();
                removeBookmark(b.verseKey);
              }}
              hitSlop={8}
              style={styles.removeBtn}
            >
              <Icon name="close" color={j.muted} size={15} />
            </Pressable>
          </View>
        );
      })}
    </Glass>
  );
}

/** Rough row height, used only to get near a row the list has not measured yet. */
const ROW_ESTIMATE = 66;

/**
 * The reader's "Surahs" chooser: search, where-revealed filter and a juz strip over the 114
 * surahs. A row picks a surah; the bar at the bottom opens it in the reader behind the sheet.
 */
export function MapSheet() {
  const j = useJariya();
  const w = useSurahChooser();
  const listRef = useRef<FlatList<Chapter>>(null);
  const { jump } = w;
  useEffect(() => {
    if (!jump) return;
    // After the commit that cleared the filters, so the index is the row's place in the full list.
    const timer = setTimeout(() => listRef.current?.scrollToIndex({ index: jump.target - 1, viewPosition: 0, animated: true }), 0);
    return () => clearTimeout(timer);
  }, [jump]);

  const ready = !!w.chapters.data && !w.chapters.error;
  // Everything scrolls in one list: in an iOS form sheet a fixed block above the list gets laid out
  // under the sheet's top edge and cut off (same fix as OfflineMushafSheet).
  const top = (
    <View style={styles.top}>
        <View style={styles.header}>
          <View style={styles.names}>
            <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{text.title}</Text>
            <Text style={[styles.rowSub, { color: j.muted }]}>{w.countText}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={text.close} onPress={() => router.back()} style={styles.close}>
            <Icon name="close" color={j.ink} size={20} />
          </Pressable>
        </View>

        <View style={[styles.search, { borderColor: j.cardBorder, backgroundColor: j.surface }]}>
          <Icon name="search" color={j.muted} size={18} />
          <TextInput
            value={w.query}
            onChangeText={w.setQuery}
            accessibilityLabel={text.searchLabel}
            placeholder={text.searchPlaceholder}
            placeholderTextColor={j.muted}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            clearButtonMode="while-editing"
            style={[styles.searchInput, { color: j.ink }]}
          />
        </View>

        <View accessibilityLabel={text.placeGroup} style={[styles.places, { borderColor: j.cardBorder }]}>
          {PLACES.map((p) => {
            const on = p.value === w.place;
            return (
              <Pressable
                key={p.value}
                accessibilityRole="button"
                accessibilityLabel={p.label}
                accessibilityState={{ selected: on }}
                hitSlop={{ top: 3, bottom: 3 }}
                onPress={() => w.setPlace(p.value)}
                style={[styles.place, on && { backgroundColor: j.buttonFill }]}
              >
                <Text numberOfLines={1} style={[styles.placeText, { color: on ? j.buttonInk : j.muted }]}>{p.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.juzRow}>
          <Text style={[styles.caps, { color: j.muted }]}>{text.juz}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel={text.juzGroup} style={styles.juzScroll} contentContainerStyle={styles.juzStrip} keyboardShouldPersistTaps="handled">
            {w.juzNumbers.map((n) => {
              const on = n === w.juz;
              return (
                <Pressable
                  key={n}
                  accessibilityRole="button"
                  accessibilityLabel={text.juzJump(n)}
                  accessibilityState={{ selected: on }}
                  onPress={() => w.jumpToJuz(n)}
                  style={[styles.juz, { borderColor: on ? j.buttonFill : j.cardBorder }, on && { backgroundColor: j.buttonFill }]}
                >
                  <Text maxFontSizeMultiplier={1.3} style={[styles.juzText, { color: on ? j.buttonInk : j.ink }]}>{n}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
    </View>
  );

  return (
    <View style={styles.screen}>
      <FlatList
        ref={listRef}
        testID="surah-chooser-list"
        data={ready ? w.list : []}
        keyExtractor={(c) => String(c.id)}
        extraData={`${w.current}:${w.picked}`}
        renderItem={({ item }) => <SurahRow c={item} current={item.id === w.current} picked={item.id === w.picked} onPick={w.pick} />}
        ListHeaderComponent={
          <>
            {top}
            {w.chapters.data && ready ? <SavedBookmarks chapters={w.chapters.data} /> : null}
            {ready && w.now ? <NowReading w={w} now={w.now} /> : null}
          </>
        }
        ListEmptyComponent={
          w.chapters.error ? (
            <View style={styles.status}>
              <ErrorCard error={w.chapters.error} message={copy.errorSurah} onRetry={() => void w.chapters.refetch()} />
            </View>
          ) : !w.chapters.data ? (
            <View style={styles.status}>
              <ShimmerList rows={8} />
            </View>
          ) : (
            <View style={styles.empty}>
              <Text accessibilityRole="header" style={[styles.rowTitle, { color: j.ink }]}>{text.emptyTitle}</Text>
              <Text style={[styles.emptyBody, { color: j.muted }]}>{text.emptyBody}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={text.clear} onPress={w.clear} style={[styles.action, styles.actionEdge, styles.clear, { borderColor: j.cardBorder }]}>
                <Text style={[styles.actionText, { color: j.ink }]}>{text.clear}</Text>
              </Pressable>
            </View>
          )
        }
        onScrollToIndexFailed={({ index }) => {
          // The row is not laid out yet: go near it, then land on it once it is.
          listRef.current?.scrollToOffset({ offset: index * ROW_ESTIMATE, animated: false });
          setTimeout(() => listRef.current?.scrollToIndex({ index, viewPosition: 0, animated: false }), 60);
        }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={12}
        windowSize={9}
        contentContainerStyle={styles.list}
      />

      {w.pickedSurah ? (
        <Glass testID="surah-open-bar" style={styles.openBar}>
          <View style={styles.names} accessibilityLiveRegion="polite">
            <Text numberOfLines={1} style={[styles.openName, { color: j.ink }]}>{w.pickedSurah.nameSimple}</Text>
            <Text numberOfLines={1} style={[styles.rowSub, { color: j.muted }]}>{w.pickedSub}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={text.open} onPress={w.openPicked} style={[styles.action, styles.openButton, { backgroundColor: j.buttonFill }]}>
            <Text style={[styles.actionText, { color: j.buttonInk }]}>{text.open}</Text>
          </Pressable>
        </Glass>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 16, paddingHorizontal: 14 },
  names: { flex: 1, minWidth: 0 },
  title: { fontFamily: font.display, fontSize: 22, lineHeight: 28 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    marginTop: 10,
    marginHorizontal: 14,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  searchInput: { flex: 1, minHeight: 44, paddingVertical: 0, fontFamily: font.ui, fontSize: 16 },
  places: { flexDirection: 'row', gap: 2, marginTop: 10, marginHorizontal: 14, padding: 3, borderRadius: 22, borderWidth: 1 },
  place: { flex: 1, minHeight: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  placeText: { fontFamily: font.uiSemiBold, fontSize: 14 },
  juzRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, paddingLeft: 18 },
  // Fills the rest of the row, so the strip scrolls instead of running off the sheet.
  juzScroll: { flex: 1, flexGrow: 1 },
  juzStrip: { gap: 6, paddingRight: 14 },
  juz: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  juzText: { fontFamily: font.uiSemiBold, fontSize: 14 },
  caps: { fontFamily: font.uiSemiBold, fontSize: 12, letterSpacing: 0.6 },
  status: { paddingVertical: 14, paddingHorizontal: 2 },
  // The top block undoes the list's side padding so its own margins line up with the sheet edge.
  top: { marginHorizontal: -12, marginBottom: 10 },
  list: { paddingHorizontal: 12, paddingBottom: 110 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 16, borderWidth: 2 },
  rowTitle: { fontFamily: font.uiSemiBold, fontSize: 16, lineHeight: 22 },
  rowSub: { fontFamily: font.ui, fontSize: 13, lineHeight: 18 },
  glyph: { fontFamily: SURAH_NAME_FONT, fontSize: 30, lineHeight: 40 },
  nowGlyph: { fontSize: 36, lineHeight: 46 },
  badge: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  star: { position: 'absolute', width: 24, height: 24, borderRadius: 3, borderWidth: 1.4 },
  starTurned: { transform: [{ rotate: '45deg' }] },
  badgeText: { fontFamily: font.uiSemiBold, fontSize: 13 },
  now: { borderRadius: 20, borderWidth: 1, paddingVertical: 12, paddingLeft: 14, paddingRight: 12, marginBottom: 8 },
  nowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nowName: { fontFamily: font.uiSemiBold, fontSize: 18, lineHeight: 24 },
  track: { height: 4, borderRadius: 2, marginTop: 10, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  action: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  actionWide: { flex: 1 },
  actionEdge: { borderWidth: 1 },
  actionText: { fontFamily: font.uiSemiBold, fontSize: 13 },
  empty: { alignItems: 'center', paddingVertical: 36, paddingHorizontal: 20 },
  emptyBody: { fontFamily: font.ui, fontSize: 14, lineHeight: 20, marginTop: 4, textAlign: 'center' },
  clear: { marginTop: 14 },
  openBar: { position: 'absolute', left: 12, right: 12, bottom: 24, borderRadius: 26, paddingVertical: 10, paddingLeft: 16, paddingRight: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  openName: { fontFamily: font.uiSemiBold, fontSize: 16, lineHeight: 22 },
  openButton: { minWidth: 96 },
  bookmarksCard: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, paddingVertical: 10, gap: 4, marginBottom: 8 },
  bookmarksHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  bookmarksTitle: { fontFamily: font.uiSemiBold, fontSize: 12, letterSpacing: 0.4 },
  bookmarkRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, paddingVertical: 4 },
  bookmarkMain: { flex: 1, justifyContent: 'center' },
  bookmarkName: { fontFamily: font.uiSemiBold, fontSize: 14.5 },
  bookmarkSub: { fontFamily: font.ui, fontSize: 12, marginTop: 1 },
  removeBtn: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
});
