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
import { layoutNeedsWordTimings, reciterFitsLayout, useReaderSettings } from './readerSettings';
import { currentReciter, groupPeople, styleLabel, type ReciterPerson } from './reciterCatalog';
import { arabicName } from './reciterNames';
import { reciterTiming } from './popularReciters';
import { sheet } from './sheetStyles';
import type { Reciter, ReciterSource } from '../../api/types';
import { quranLtr } from '../../ui/quranDirection';

/** How closely the text follows this recording: by word, by ayah, or not at all. */
export const timingOf = (r: Reciter) => {
  const timing = reciterTiming(r.id, r.kind, r.source);
  return timing === 'word' ? copy.reciterTimedWords : timing === 'ayah' ? copy.reciterTimedAyahs : copy.reciterUntimed;
};

/** The second line under a reciter: the style of the recording, if it has one, and how the text follows it. */
export const detailOf = (r: Reciter) => [styleLabel(r.style), timingOf(r)].filter(Boolean).join(' · ');

/** The name of one of a person's recordings, on its pill. */
export const recordingName = (r: Reciter) => styleLabel(r.style) ?? copy.reciterStyleStandard;

export const isPicked = (r: Reciter, pick: { id: Reciter['id']; kind: Reciter['kind']; source: ReciterSource }) =>
  r.id === pick.id && r.kind === pick.kind && r.source === pick.source;

/** The recording a person's row describes: the chosen one when it is theirs, otherwise their first. */
export const shownRecording = (p: ReciterPerson, pick: Parameters<typeof isPicked>[1]) =>
  p.recordings.find((r) => isPicked(r, pick)) ?? p.recordings[0];

/**
 * Every reciter, one row each in alphabetical order, with the name also written in Arabic. A reciter
 * with several recordings (murattal and mujawwad) offers them as pills in their row. Picking another
 * stops the old recitation.
 */
export function ReciterSheet() {
  const reciterId = useReaderSettings((s) => s.reciterId);
  const reciterKind = useReaderSettings((s) => s.reciterKind);
  const reciterSource = useReaderSettings((s) => s.reciterSource);
  const setReciter = useReaderSettings((s) => s.setReciter);
  const layout = useReaderSettings((s) => s.layout);
  return (
    <ReciterPicker
      pick={{ id: reciterId, kind: reciterKind, source: reciterSource }}
      offer={(r) => reciterFitsLayout(r, layout)}
      onPick={(r) => setReciter(r.id, r.kind, r.source)}
      subtitle={layoutNeedsWordTimings(layout) ? copy.reciterWordTimedSubtitle : copy.reciterSubtitle}
    />
  );
}

/** The reciter list itself: which reciters it offers, the current pick and where a new pick goes come from the caller. */
export function ReciterPicker({
  pick,
  offer,
  onPick,
  subtitle,
}: {
  pick: { id: Reciter['id']; kind: Reciter['kind']; source: ReciterSource };
  offer: (r: Reciter) => boolean;
  onPick: (r: Reciter) => void;
  subtitle: string;
}) {
  const j = useJariya();
  const reciters = useReciters();
  const [query, setQuery] = useState('');
  const offered = useMemo(() => (reciters.data ?? []).filter(offer), [reciters.data, offer]);
  const people = useMemo(() => groupPeople(offered, query), [offered, query]);
  const current = reciters.data ? currentReciter(reciters.data, pick.id, pick.kind, pick.source) : null;

  const choose = (r: Reciter) => {
    if (isPicked(r, pick)) return;
    void haptics.select();
    // The loaded audio belongs to the old reciter; play starts afresh with the new one.
    const player = usePlayer.getState();
    if (player.playing || player.verseKey !== null) player.stop();
    onPick(r);
  };

  return (
    <ScrollView contentContainerStyle={sheet.body} keyboardShouldPersistTaps="handled" stickyHeaderIndices={[2]}>
      <Text accessibilityRole="header" style={[sheet.heading, { color: j.ink }]}>
        {copy.reciter}
      </Text>
      <Text style={[sheet.subtitle, { color: j.soft }]}>{subtitle}</Text>
      <View style={{ backgroundColor: j.bg, paddingBottom: 4 }}>
        <TextInput
          testID="reciter-search"
          accessibilityLabel={copy.reciterSearch}
          placeholder={copy.reciterSearch}
          placeholderTextColor={j.muted}
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          returnKeyType="search"
          style={[styles.search, { color: j.ink, borderColor: j.outline, backgroundColor: j.card }]}
        />
      </View>
      {reciters.error ? (
        <ErrorCard error={reciters.error} message={copy.errorReciters} onRetry={() => void reciters.refetch()} />
      ) : reciters.isLoading || !reciters.data ? (
        <ShimmerList rows={4} rowHeight={64} />
      ) : (
        <View style={styles.list}>
          {current && query === '' ? <NowListening reciter={current} /> : null}
          {people.length === 0 ? <Text style={[sheet.subtitle, { color: j.soft }]}>{copy.reciterNoMatch(query.trim())}</Text> : null}
          <View accessibilityRole="radiogroup" accessibilityLabel={copy.reciter} style={[styles.card, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
            {people.map((p, i) => (
              <PersonRow key={p.key} person={p} pick={pick} first={i === 0} onChoose={choose} />
            ))}
          </View>
          <Text style={[styles.rights, { color: j.muted }]}>{copy.reciterRights}</Text>
        </View>
      )}
    </ScrollView>
  );
}

/** The chosen reciter on a deep panel, the Arabic name set large where a photo would be. */
function NowListening({ reciter }: { reciter: Reciter }) {
  const j = useJariya();
  const arabic = arabicName(reciter);
  return (
    <View
      testID="reciter-current"
      accessible
      accessibilityLabel={`${copy.reciterCurrent}, ${reciter.name}`}
      style={[styles.current, { backgroundColor: j.buttonFill }]}
    >
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, styles.dim, { color: j.buttonInk }]}>
        {copy.reciterCurrent}
      </Text>
      {arabic ? (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.arabicLarge, { color: j.buttonInk }]}>
          {arabic}
        </Text>
      ) : null}
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[arabic ? styles.currentName : styles.currentNameAlone, { color: j.buttonInk }]}>
        {reciter.name}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, styles.dim, { color: j.buttonInk }]}>
        {detailOf(reciter)}
      </Text>
    </View>
  );
}

type RowProps = {
  person: ReciterPerson;
  pick: Parameters<typeof isPicked>[1];
  first: boolean;
  onChoose: (r: Reciter) => void;
};

/**
 * One reciter: a mark, the name with how the text follows, and the Arabic name at the far edge. With
 * one recording the whole row is the choice; with several, each pill is.
 */
function PersonRow({ person, pick, first, onChoose }: RowProps) {
  const j = useJariya();
  const shown = shownRecording(person, pick);
  const selected = person.recordings.some((r) => isPicked(r, pick));
  const single = person.recordings.length === 1;
  const detail = single ? detailOf(shown) : timingOf(shown);

  const body = (
    <>
      <View style={[styles.mark, selected ? { backgroundColor: j.accent, borderColor: j.accent } : { borderColor: j.outline }]}>
        {selected ? <View style={[styles.markDot, { backgroundColor: j.buttonInk }]} /> : null}
      </View>
      <View style={styles.rowMain}>
        <Text style={[styles.name, { color: j.ink }]}>{person.name}</Text>
        <Text style={[styles.small, { color: j.muted }]}>{detail}</Text>
        {single ? null : (
          <View style={styles.pills}>
            {person.recordings.map((r) => {
              const on = isPicked(r, pick);
              const label = recordingName(r);
              return (
                <Pressable
                  key={`${r.source}:${r.kind}:${r.id}`}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${person.name}, ${label}, ${timingOf(r)}`}
                  onPress={() => onChoose(r)}
                  hitSlop={6}
                  style={[styles.pill, on ? { backgroundColor: j.accent, borderColor: j.accent } : { borderColor: j.outline }]}
                >
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.pillText, { color: on ? j.buttonInk : j.ink }]}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
      {person.arabic ? (
        <Text
          accessible={false}
          importantForAccessibility="no"
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          numberOfLines={2}
          style={[styles.arabic, { color: selected ? j.accent : j.soft }]}
        >
          {person.arabic}
        </Text>
      ) : null}
    </>
  );

  const rowStyle = [styles.row, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: j.cardBorder }, selected && { backgroundColor: j.tintFill }];
  if (!single) return <View style={rowStyle}>{body}</View>;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${person.name}, ${detail}`}
      onPress={() => onChoose(shown)}
      style={rowStyle}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  search: { minHeight: 44, borderWidth: 1, borderRadius: 22, paddingHorizontal: 16, fontFamily: 'Inter-Regular', fontSize: 16 },
  list: { gap: 16 },
  current: { borderRadius: 24, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 18, gap: 2 },
  arabicLarge: { fontFamily: 'AmiriQuran', fontSize: 34, lineHeight: 64, textAlign: 'right', writingDirection: 'rtl', ...quranLtr },
  currentName: { fontFamily: 'Inter-SemiBold', fontSize: 17 },
  currentNameAlone: { fontFamily: 'Inter-SemiBold', fontSize: 22, marginTop: 6 },
  dim: { opacity: 0.8 },
  card: { borderRadius: 24, borderWidth: 1, overflow: 'hidden' },
  row: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  mark: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  markDot: { width: 8, height: 8, borderRadius: 4 },
  rowMain: { flex: 1, gap: 2 },
  name: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  arabic: { fontFamily: 'AmiriQuran', fontSize: 21, lineHeight: 40, textAlign: 'right', writingDirection: 'rtl', maxWidth: '42%', ...quranLtr },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  pill: { minHeight: 32, borderRadius: 16, borderWidth: 1, paddingHorizontal: 14, justifyContent: 'center' },
  pillText: { fontFamily: 'Inter-Medium', fontSize: 14 },
  small: { fontFamily: 'Inter-Regular', fontSize: 13 },
  rights: { fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 17 },
});
