import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { router } from '../../navigation/router';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { AccessibleTextInput as TextInput } from '../../ui/AccessibleTextInput';
import { useReciters } from '../../api/queries';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { ErrorCard } from '../../ui/ErrorCard';
import { Glass } from '../../ui/Glass';
import { Icon } from '../../ui/icons';
import { ShimmerList } from '../../ui/Shimmer';
import { useA11y } from '../../ui/a11y';
import { layoutNeedsWordTimings, reciterFitsLayout, useReaderSettings } from './readerSettings';
import { currentReciter, groupPeople, styleLabel, type ReciterPerson } from './reciterCatalog';
import { arabicName } from './reciterNames';
import { reciterTiming } from './popularReciters';
import { emptyLine, filterPeople, heroDetail, RECITER_FILTERS, stylesOf, type ReciterFilter } from './reciterBoard';
import { useReciterFavourites } from './reciterFavourites';
import { sampleKey, useReciterSample } from './reciterSample';
import { reciterText } from './reciterText';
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

type Pick = Parameters<typeof isPicked>[1];

/**
 * Every reciter, one row each in alphabetical order: a sample to hear, the name with its Arabic
 * spelling, and a heart to keep them. The reciter now reading sits on top, with their styles
 * (murattal and mujawwad) to switch between. Picking another stops the old recitation.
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
      subtitle={layoutNeedsWordTimings(layout) ? copy.reciterWordTimedSubtitle : reciterText.tapToSwitch}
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
  pick: Pick;
  offer: (r: Reciter) => boolean;
  onPick: (r: Reciter) => void;
  subtitle: string;
}) {
  const j = useJariya();
  const reciters = useReciters();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ReciterFilter>('all');
  const favourites = useReciterFavourites((s) => s.keys);
  const toggleFavourite = useReciterFavourites((s) => s.toggle);
  const sample = useReciterSample((s) => s.key);
  const offered = useMemo(() => (reciters.data ?? []).filter(offer), [reciters.data, offer]);
  const everyone = useMemo(() => groupPeople(offered, ''), [offered]);
  const people = useMemo(() => filterPeople(groupPeople(offered, query), filter, favourites), [offered, query, filter, favourites]);
  const current = reciters.data ? currentReciter(reciters.data, pick.id, pick.kind, pick.source) : null;
  const currentPerson = everyone.find((p) => p.recordings.some((r) => isPicked(r, pick))) ?? null;

  // The sample belongs to this list: it falls silent when the list closes.
  useEffect(() => () => useReciterSample.getState().close(), []);

  const choose = (r: Reciter) => {
    if (isPicked(r, pick)) return;
    void haptics.select();
    // The loaded audio belongs to the old reciter; play starts afresh with the new one.
    const player = usePlayer.getState();
    if (player.playing || player.verseKey !== null) player.stop();
    onPick(r);
  };
  const hear = (r: Reciter) => {
    void haptics.select();
    void useReciterSample.getState().toggle(r);
  };

  return (
    <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" stickyHeaderIndices={[2]}>
      <View style={styles.header}>
        <Pressable
          testID="reciter-close"
          accessibilityRole="button"
          accessibilityLabel={copy.readerClose}
          onPress={() => router.back()}
          style={styles.iconButton}
        >
          <View style={styles.turnDown}>
            <Icon name="chevron" color={j.ink} size={22} mirror={false} />
          </View>
        </Pressable>
        <View style={styles.titles}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
            {reciterText.title}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.caption, styles.centred, { color: j.muted }]}>
            {subtitle}
          </Text>
        </View>
        <View style={styles.iconButton} />
      </View>
      {current ? (
        <Hero
          reciter={current}
          recordings={currentPerson?.recordings ?? [current]}
          pick={pick}
          playing={sample === sampleKey(current)}
          onHear={() => hear(current)}
          onChoose={choose}
        />
      ) : (
        <View />
      )}
      <View style={[styles.tools, { backgroundColor: j.bg }]}>
        <View style={[styles.search, { borderColor: j.outline, backgroundColor: j.card }]}>
          <Icon name="search" color={j.muted} size={18} />
          <TextInput
            testID="reciter-search"
            accessibilityLabel={copy.reciterSearch}
            placeholder={reciterText.searchPlaceholder}
            placeholderTextColor={j.muted}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            returnKeyType="search"
            style={[styles.searchInput, { color: j.ink }]}
          />
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          accessibilityLabel={reciterText.filter}
          contentContainerStyle={styles.chips}
        >
          {RECITER_FILTERS.map((f) => {
            const on = f.value === filter;
            return (
              <Pressable
                key={f.value}
                testID={`reciter-filter-${f.value}`}
                accessibilityRole="button"
                accessibilityLabel={f.label}
                accessibilityHint={reciterText.filter}
                accessibilityState={{ selected: on }}
                onPress={() => {
                  if (on) return;
                  void haptics.select();
                  setFilter(f.value);
                }}
                style={styles.chipTouch}
              >
                <View style={[styles.chip, on ? { backgroundColor: j.accent, borderColor: j.accent } : { borderColor: j.outline }]}>
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.chipText, { color: on ? j.buttonInk : j.ink }]}>
                    {f.label}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      {reciters.error ? (
        <ErrorCard error={reciters.error} message={copy.errorReciters} onRetry={() => void reciters.refetch()} />
      ) : reciters.isLoading || !reciters.data ? (
        <ShimmerList rows={4} rowHeight={62} />
      ) : (
        <View style={styles.list}>
          {people.length === 0 ? (
            <Text testID="reciter-empty" style={[styles.empty, { color: j.muted }]}>
              {emptyLine(filter, query)}
            </Text>
          ) : null}
          <View accessibilityRole="radiogroup" accessibilityLabel={copy.reciter} style={styles.rows}>
            {people.map((p) => {
              const shown = shownRecording(p, pick);
              return (
                <PersonRow
                  key={p.key}
                  person={p}
                  pick={pick}
                  playing={sample === sampleKey(shown)}
                  favourite={favourites.includes(p.key)}
                  onChoose={choose}
                  onHear={hear}
                  onFavourite={() => {
                    void haptics.select();
                    toggleFavourite(p.key);
                  }}
                />
              );
            })}
          </View>
          <Text style={[styles.rights, { color: j.muted }]}>{copy.reciterRights}</Text>
        </View>
      )}
    </ScrollView>
  );
}

type HeroProps = {
  reciter: Reciter;
  recordings: readonly Reciter[];
  pick: Pick;
  playing: boolean;
  onHear: () => void;
  onChoose: (r: Reciter) => void;
};

/** The reciter now reading: a sample to hear, the name in both scripts, and their styles to switch between. */
function Hero({ reciter, recordings, pick, playing, onHear, onChoose }: HeroProps) {
  const j = useJariya();
  const arabic = arabicName(reciter);
  return (
    <Glass radius={28} style={styles.hero} testID="reciter-current">
      <View style={styles.heroTop}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.heroLabel, { color: j.muted }]}>
          {reciterText.readingForYou}
        </Text>
        <View style={styles.ready}>
          <View style={[styles.dot, { backgroundColor: j.gold }]} />
          <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.caption, { color: j.muted }]}>
            {playing ? reciterText.playingSample : reciterText.ready}
          </Text>
        </View>
      </View>
      <View style={styles.heroMain}>
        <Pressable
          testID="reciter-hero-sample"
          accessibilityRole="button"
          accessibilityLabel={playing ? reciterText.stopSample : reciterText.hearSample(reciter.name)}
          accessibilityState={{ selected: playing }}
          onPress={onHear}
          style={[styles.heroPlay, { backgroundColor: j.accent }]}
        >
          <Icon name={playing ? 'pause' : 'play'} color={j.buttonInk} size={26} mirror={false} />
        </Pressable>
        <View style={styles.heroNames}>
          {arabic ? (
            <Text
              accessible={false}
              importantForAccessibility="no"
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              numberOfLines={1}
              style={[styles.heroArabic, { color: j.accent }]}
            >
              {arabic}
            </Text>
          ) : null}
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1} style={[styles.heroName, { color: j.ink }]}>
            {reciter.name}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.caption, styles.heroDetail, { color: j.muted }]}>
            {heroDetail(reciter)}
          </Text>
        </View>
      </View>
      {recordings.length > 1 ? (
        <View accessibilityRole="radiogroup" accessibilityLabel={reciterText.styleGroup} style={[styles.segments, { borderColor: j.outline }]}>
          {recordings.map((r) => {
            const on = isPicked(r, pick);
            const label = recordingName(r);
            return (
              <Pressable
                key={sampleKey(r)}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${r.name}, ${label}, ${timingOf(r)}`}
                onPress={() => onChoose(r)}
                style={styles.segmentTouch}
              >
                <View style={[styles.segment, on && { backgroundColor: j.accent }]}>
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1} style={[styles.chipText, { color: on ? j.buttonInk : j.muted }]}>
                    {label}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </Glass>
  );
}

const BAR_DELAYS = [0, 200, 400];

/** Three bars that rise and fall while a sample sounds; still when motion is reduced. */
function Equaliser({ color }: { color: string }) {
  const { reduceMotion } = useA11y();
  const [bars] = useState(() => BAR_DELAYS.map(() => new Animated.Value(0)));
  useEffect(() => {
    if (reduceMotion) return undefined;
    const loops = bars.map((bar, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(bar, { toValue: 1, duration: 450, delay: i === 0 ? 0 : BAR_DELAYS[i], easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
          Animated.timing(bar, { toValue: 0, duration: 450, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        ]),
      ),
    );
    loops.forEach((loop) => loop.start());
    return () => loops.forEach((loop) => loop.stop());
  }, [bars, reduceMotion]);
  return (
    <View testID="reciter-equaliser" style={styles.equaliser}>
      {bars.map((bar, i) => (
        <Animated.View
          key={i}
          style={[
            styles.bar,
            { backgroundColor: color },
            reduceMotion
              ? { height: 10 }
              : { transform: [{ scaleY: bar.interpolate({ inputRange: [0, 1], outputRange: [5 / 16, 1] }) }] },
          ]}
        />
      ))}
    </View>
  );
}

const HEART = 'M12 20.5s-7.5-4.7-9.3-9.4A5.3 5.3 0 0112 6.6a5.3 5.3 0 019.3 4.5c-1.8 4.7-9.3 9.4-9.3 9.4z';

type RowProps = {
  person: ReciterPerson;
  pick: Pick;
  playing: boolean;
  favourite: boolean;
  onChoose: (r: Reciter) => void;
  onHear: (r: Reciter) => void;
  onFavourite: () => void;
};

/** One reciter: a sample to hear, the name with its Arabic spelling and styles (the choice), and a heart. */
function PersonRow({ person, pick, playing, favourite, onChoose, onHear, onFavourite }: RowProps) {
  const j = useJariya();
  const shown = shownRecording(person, pick);
  const selected = person.recordings.some((r) => isPicked(r, pick));
  const detail = person.recordings.length === 1 ? detailOf(shown) : timingOf(shown);
  const styleNames = stylesOf(person);
  const under = selected ? reciterText.readingNow : styleNames.length > 0 ? styleNames.join(' · ') : timingOf(shown);
  const heart = favourite ? j.gold : j.muted;
  return (
    <View style={[styles.row, selected && { backgroundColor: j.tintFill }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={playing ? reciterText.stopSampleOf(person.name) : reciterText.hearSample(person.name)}
        accessibilityState={{ selected: playing }}
        onPress={() => onHear(shown)}
        style={[styles.play, selected ? { backgroundColor: j.accent, borderColor: j.accent } : { borderColor: j.outline }]}
      >
        {playing ? (
          <Equaliser color={selected ? j.buttonInk : j.ink} />
        ) : (
          <Icon name="play" color={selected ? j.buttonInk : j.ink} size={18} mirror={false} />
        )}
      </Pressable>
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ selected }}
        accessibilityLabel={`${person.name}, ${detail}`}
        onPress={() => onChoose(shown)}
        style={styles.rowMain}
      >
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1} style={[styles.name, { color: j.ink }]}>
          {person.name}
        </Text>
        <View style={styles.under}>
          {person.arabic ? (
            <Text
              accessible={false}
              importantForAccessibility="no"
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              numberOfLines={1}
              style={[styles.arabic, { color: j.muted }]}
            >
              {person.arabic}
            </Text>
          ) : null}
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1} style={[styles.caption, styles.underText, { color: j.muted }]}>
            {under}
          </Text>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={favourite ? reciterText.removeFavourite(person.name) : reciterText.addFavourite(person.name)}
        accessibilityState={{ selected: favourite }}
        onPress={onFavourite}
        style={styles.iconButton}
      >
        <Svg width={20} height={20} viewBox="0 0 24 24">
          <Path d={HEART} stroke={heart} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill={favourite ? heart : 'none'} />
        </Svg>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 14, paddingTop: 14, paddingBottom: 24, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center' },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  turnDown: { transform: [{ rotate: '90deg' }] },
  titles: { flex: 1, alignItems: 'center', gap: 1 },
  title: { fontFamily: 'Inter-SemiBold', fontSize: 15 },
  caption: { fontFamily: 'Inter-Regular', fontSize: 12 },
  centred: { textAlign: 'center' },
  hero: { paddingTop: 14, paddingHorizontal: 16, paddingBottom: 16, gap: 10 },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  heroLabel: { fontFamily: 'Inter-SemiBold', fontSize: 12, flexShrink: 1 },
  ready: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  heroMain: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  heroPlay: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  heroNames: { flex: 1, minWidth: 0 },
  heroArabic: { fontFamily: 'NotoKufiArabic-Regular', fontSize: 17, lineHeight: 30, textAlign: 'left', writingDirection: 'rtl', ...quranLtr },
  heroName: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  heroDetail: { marginTop: 2 },
  segments: { flexDirection: 'row', height: 44, borderRadius: 22, borderWidth: 1, paddingHorizontal: 3 },
  segmentTouch: { flex: 1, height: 42, justifyContent: 'center' },
  segment: { height: 36, borderRadius: 18, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  tools: { gap: 12, paddingBottom: 4 },
  search: { height: 44, borderWidth: 1, borderRadius: 22, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchInput: { flex: 1, minWidth: 0, height: 44, padding: 0, fontFamily: 'Inter-Regular', fontSize: 15 },
  chips: { flexDirection: 'row', gap: 6 },
  chipTouch: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  chip: { height: 36, borderRadius: 18, borderWidth: 1, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  list: { gap: 16 },
  rows: { gap: 2 },
  empty: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 12 },
  row: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 8, paddingRight: 4, borderRadius: 18 },
  play: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  equaliser: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3, height: 16 },
  bar: { width: 3, height: 16, borderRadius: 1.5 },
  rowMain: { flex: 1, minWidth: 0, minHeight: 62, justifyContent: 'center', gap: 2 },
  name: { fontFamily: 'Inter-SemiBold', fontSize: 15 },
  under: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  underText: { flexShrink: 1 },
  arabic: { fontFamily: 'NotoKufiArabic-Regular', fontSize: 12, lineHeight: 22, writingDirection: 'rtl', flexShrink: 1, ...quranLtr },
  rights: { fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 17 },
});
