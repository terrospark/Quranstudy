import { router } from '../../navigation/router';
import { memo, useCallback, useMemo, useState } from 'react';
import { Pressable, SectionList, StyleSheet, View } from 'react-native';
import { useHifz } from '../../api/hifz';
import { useActiveLearnerId, useChapters } from '../../api/queries';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { AccessibleTextInput as TextInput } from '../../ui/AccessibleTextInput';
import { ErrorCard } from '../../ui/ErrorCard';
import { Icon } from '../../ui/icons';
import { ShimmerList } from '../../ui/Shimmer';
import { RubStar } from './controls/RubStar';
import { useReciteChoice } from './reciteChoice';
import { surahRows, type SurahRow } from './surahRows';

/**
 * Which surah to recite from memory: a sheet with search, the learner's own surahs first (each with how
 * much of it they know), then every other surah. "Let Jariya choose" at the top goes back to what is due.
 */
export function ReciteSurahSheet() {
  const j = useJariya();
  const chapters = useChapters();
  const learnerId = useActiveLearnerId();
  const progress = useHifz(learnerId);
  const chosen = useReciteChoice((s) => s.chapter);
  const choose = useReciteChoice((s) => s.choose);
  const [query, setQuery] = useState('');

  const rows = useMemo(
    () => surahRows(chapters.data ?? [], learnerId ? progress.data ?? [] : [], query),
    [chapters.data, progress.data, learnerId, query],
  );
  const sections = useMemo(
    () =>
      [
        { key: 'known', title: copy.reciteSurahsKnown, data: rows.known },
        { key: 'all', title: copy.reciteSurahsAll, data: rows.rest },
      ].filter((s) => s.data.length > 0),
    [rows],
  );

  const pick = useCallback(
    (chapter: number | null) => {
      void haptics.select();
      choose(chapter);
      router.back();
    },
    [choose],
  );

  const header = (
    <View style={styles.headerWrap}>
      <View style={styles.header}>
        <Pressable
          testID="recite-surah-close"
          accessibilityRole="button"
          accessibilityLabel={copy.reciteClose}
          onPress={() => router.back()}
          style={styles.iconButton}
        >
          <View style={styles.turnDown}>
            <Icon name="chevron" color={j.ink} size={22} mirror={false} />
          </View>
        </Pressable>
        <View style={styles.titles}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
            {copy.chooseSurah}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.caption, { color: j.muted }]}>
            {copy.recitePanelTitle}
          </Text>
        </View>
        <View style={styles.iconButton} />
      </View>
      <View style={[styles.search, { borderColor: j.outline, backgroundColor: j.bg }]}>
        <Icon name="search" color={j.muted} size={18} />
        <TextInput
          testID="recite-surah-search"
          accessibilityLabel={copy.reciteSurahSearch}
          placeholder={copy.reciteSurahSearch}
          placeholderTextColor={j.muted}
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          clearButtonMode="while-editing"
          style={[styles.searchInput, { color: j.ink }]}
        />
      </View>
      {query.trim() === '' ? (
        <Pressable
          testID="recite-surah-suggested"
          accessibilityRole="button"
          accessibilityLabel={`${copy.reciteSuggested}. ${copy.reciteSuggestedHint}`}
          accessibilityState={{ selected: chosen === null }}
          onPress={() => pick(null)}
          style={({ pressed }) => [
            styles.suggested,
            { borderColor: chosen === null ? j.gold : j.outline, backgroundColor: j.bg, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <RubStar size={28} color={j.gold} />
          <View style={styles.rowText}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.name, { color: j.ink }]}>
              {copy.reciteSuggested}
            </Text>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.detail, { color: j.muted }]}>
              {copy.reciteSuggestedHint}
            </Text>
          </View>
          {chosen === null ? <Icon name="check" color={j.goldText} size={20} /> : null}
        </Pressable>
      ) : null}
    </View>
  );

  if (!chapters.data) {
    return (
      <View style={styles.body}>
        {header}
        {chapters.isError ? <ErrorCard error={chapters.error} onRetry={() => void chapters.refetch()} /> : <ShimmerList rows={8} />}
      </View>
    );
  }

  return (
    <SectionList
      testID="recite-surah-list"
      sections={sections}
      keyExtractor={(r) => String(r.id)}
      contentContainerStyle={styles.body}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      stickySectionHeadersEnabled={false}
      initialNumToRender={20}
      ListHeaderComponent={header}
      ListEmptyComponent={
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.empty, { color: j.muted }]}>
          {copy.reciteSurahNoMatch(query.trim())}
        </Text>
      }
      renderSectionHeader={({ section }) => (
        <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.section, { color: j.muted }]}>
          {section.title}
        </Text>
      )}
      renderItem={({ item }) => <SurahRowView row={item} selected={item.id === chosen} onPick={pick} />}
    />
  );
}

/** One surah: its number in a medallion, its name and meaning, and a thin gold measure of what is known. */
const SurahRowView = memo(function SurahRowView({
  row,
  selected,
  onPick,
}: {
  row: SurahRow;
  selected: boolean;
  onPick: (id: number) => void;
}) {
  const j = useJariya();
  const detail = row.known > 0 ? copy.reciteSurahKnown(row.known, row.verses) : copy.reciteSurahAyat(row.verses);
  const share = row.verses > 0 ? row.known / row.verses : 0;
  return (
    <Pressable
      testID={`recite-surah-${row.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${row.name}, ${row.translated}. ${detail}`}
      accessibilityState={{ selected }}
      onPress={() => onPick(row.id)}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}
    >
      <View style={[styles.medallion, { borderColor: selected ? j.gold : j.outline }]}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.number, { color: selected ? j.goldText : j.soft }]}>
          {row.id}
        </Text>
      </View>
      <View style={styles.rowText}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1} style={[styles.name, { color: j.ink }]}>
          {row.name}
        </Text>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1} style={[styles.detail, { color: j.muted }]}>
          {`${row.translated} · ${detail}`}
        </Text>
        {row.known > 0 ? (
          <View style={[styles.meter, { backgroundColor: j.track }]}>
            <View style={[styles.meterFill, { backgroundColor: j.gold, width: `${Math.max(4, share * 100)}%` }]} />
          </View>
        ) : null}
      </View>
      {selected ? <Icon name="check" color={j.goldText} size={20} /> : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingBottom: 40 },
  headerWrap: { gap: 12, paddingTop: 8, paddingBottom: 4 },
  header: { flexDirection: 'row', alignItems: 'center' },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  turnDown: { transform: [{ rotate: '90deg' }] },
  titles: { flex: 1, alignItems: 'center', gap: 1 },
  title: { fontFamily: 'Inter-SemiBold', fontSize: 15, textAlign: 'center' },
  caption: { fontFamily: 'Inter-Regular', fontSize: 12, textAlign: 'center' },
  search: { height: 44, borderWidth: 1, borderRadius: 22, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchInput: { flex: 1, minWidth: 0, height: 44, padding: 0, fontFamily: 'Inter-Regular', fontSize: 15 },
  suggested: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14 },
  section: { fontFamily: 'Inter-SemiBold', fontSize: 13, marginTop: 18, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 6 },
  medallion: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  number: { fontFamily: 'Inter-SemiBold', fontSize: 12, fontVariant: ['tabular-nums'] },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontFamily: 'Inter-SemiBold', fontSize: 16, lineHeight: 21 },
  detail: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  meter: { height: 3, borderRadius: 2, marginTop: 4, overflow: 'hidden' },
  meterFill: { height: 3, borderRadius: 2 },
  empty: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 21, textAlign: 'center', marginTop: 32 },
});
