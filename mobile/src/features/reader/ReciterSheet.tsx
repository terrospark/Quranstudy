import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { AccessibleTextInput as TextInput } from '../../ui/AccessibleTextInput';
import { useReciters } from '../../api/queries';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { ErrorCard } from '../../ui/ErrorCard';
import { ShimmerList } from '../../ui/Shimmer';
import { Icon } from '../../ui/icons';
import { layoutNeedsWordTimings, reciterFitsLayout, useReaderSettings } from './readerSettings';
import { currentReciter, groupReciters, reciterDetail } from './reciterCatalog';
import { reciterTiming } from './popularReciters';
import { sheet } from './sheetStyles';
import type { Reciter, ReciterId, ReciterKind, ReciterSource } from '../../api/types';

export const groupTitle = (source: ReciterSource) =>
  source === 'qf' ? copy.reciterGroupQf : source === 'alquranCloud' ? copy.reciterGroupAlQuranCloud : copy.reciterGroupMp3Quran;

export const detailOf = (r: Reciter) => {
  const detail = reciterDetail(r, { alQuranCloud: copy.alQuranCloudRecitation, mp3Quran: copy.mp3QuranRecitation, fullSurah: copy.fullSurahAudio });
  return reciterTiming(r.id, r.kind, r.source) === 'none' ? [detail, copy.reciterUntimed].filter(Boolean).join(' · ') : detail;
};

/** Every reciter, searchable and grouped by source, one choice. Picking another stops the old recitation. */
export function ReciterSheet() {
  const j = useJariya();
  const reciterId = useReaderSettings((s) => s.reciterId);
  const reciterKind = useReaderSettings((s) => s.reciterKind);
  const reciterSource = useReaderSettings((s) => s.reciterSource);
  const setReciter = useReaderSettings((s) => s.setReciter);
  const reciters = useReciters();
  const [query, setQuery] = useState('');
  const layout = useReaderSettings((s) => s.layout);
  const offered = useMemo(() => (reciters.data ?? []).filter((r) => reciterFitsLayout(r, layout)), [reciters.data, layout]);
  const groups = useMemo(() => groupReciters(offered, query), [offered, query]);
  const current = reciters.data ? currentReciter(reciters.data, reciterId, reciterKind, reciterSource) : null;

  const choose = (id: ReciterId, kind: ReciterKind, source: ReciterSource) => {
    if (id === reciterId && kind === reciterKind && source === reciterSource) return;
    void haptics.select();
    // The loaded audio belongs to the old reciter; play starts afresh with the new one.
    const player = usePlayer.getState();
    if (player.playing || player.verseKey !== null) player.stop();
    setReciter(id, kind, source);
  };

  return (
    <ScrollView contentContainerStyle={sheet.body} keyboardShouldPersistTaps="handled" stickyHeaderIndices={[2]}>
      <Text accessibilityRole="header" style={[sheet.heading, { color: j.ink }]}>
        {copy.reciter}
      </Text>
      <Text style={[sheet.subtitle, { color: j.soft }]}>{layoutNeedsWordTimings(layout) ? copy.reciterWordTimedSubtitle : copy.reciterSubtitle}</Text>
      <View style={{ backgroundColor: j.bg }}>
        <TextInput
          testID="reciter-search"
          accessibilityLabel={copy.reciterSearch}
          placeholder={copy.reciterSearch}
          placeholderTextColor={j.muted}
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          returnKeyType="search"
          style={[styles.search, { color: j.ink, borderColor: j.outline }]}
        />
      </View>
      {reciters.error ? (
        <ErrorCard error={reciters.error} message={copy.errorReciters} onRetry={() => void reciters.refetch()} />
      ) : reciters.isLoading || !reciters.data ? (
        <ShimmerList rows={4} rowHeight={44} />
      ) : (
        <View style={styles.list}>
          {current && query === '' ? (
            <View testID="reciter-current" accessible accessibilityLabel={`${copy.reciterCurrent}, ${current.name}`} style={[styles.current, { borderColor: j.accent }]}>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.accent }]}>{copy.reciterCurrent}</Text>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[sheet.rowText, { color: j.ink }]}>{current.name}</Text>
            </View>
          ) : null}
          {groups.length === 0 ? (
            <Text style={[sheet.subtitle, { color: j.soft }]}>{copy.reciterNoMatch(query.trim())}</Text>
          ) : null}
          {groups.map((g) => (
            <View key={g.source} accessibilityRole="radiogroup" accessibilityLabel={groupTitle(g.source)}>
              <View style={styles.groupHead}>
                <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.groupTitle, { color: j.ink }]}>{groupTitle(g.source)}</Text>
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.muted }]}>{copy.reciterCount(g.reciters.length)}</Text>
              </View>
              {g.reciters.map((r) => {
                const selected = r.id === reciterId && r.kind === reciterKind && r.source === reciterSource;
                const detail = detailOf(r);
                return (
                  <Pressable
                    key={`${r.source}:${r.kind}:${r.id}`}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    accessibilityLabel={detail ? `${r.name}, ${detail}` : r.name}
                    onPress={() => choose(r.id, r.kind, r.source)}
                    style={sheet.row}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[sheet.rowText, { color: j.ink }]}>{r.name}</Text>
                      {detail ? <Text style={[styles.small, { color: j.muted }]}>{detail}</Text> : null}
                    </View>
                    {selected && <Icon name="check" color={j.accent} />}
                  </Pressable>
                );
              })}
            </View>
          ))}
          <Text style={[styles.rights, { color: j.muted }]}>{copy.reciterRights}</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  search: { minHeight: 44, borderWidth: 1, borderRadius: 22, paddingHorizontal: 16, fontFamily: 'Inter-Regular', fontSize: 16 },
  list: { gap: 16 },
  current: { borderLeftWidth: 3, paddingLeft: 12, paddingVertical: 6, gap: 2 },
  groupHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingVertical: 6 },
  groupTitle: { fontFamily: 'Inter-SemiBold', fontSize: 15 },
  small: { fontFamily: 'Inter-Regular', fontSize: 13 },
  rights: { fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 17 },
});
