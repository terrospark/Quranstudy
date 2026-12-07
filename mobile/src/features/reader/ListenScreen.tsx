import { useEffect, useMemo, useRef } from 'react';
import { FlatList, I18nManager, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRecitation, useVerses } from '../../api/queries';
import type { Verse } from '../../api/types';
import { usePlayer, type RangeExtra } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { usePlayRange, visibleVerseNow } from '../../state/playRange';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { pageRangeOf, stopAtOf } from './pageRange';
import { useReaderSettings } from './readerSettings';
import { useSaidWord } from './recitation';
import { arabicFace, wordText } from './script';
import { useNowPlayingMeta } from './useNowPlayingMeta';
import { RANGES, RATES, REPEAT_AYAH, SLEEP_TIMER_OPTIONS, usePlaybackSheet } from './usePlaybackSheet';
import { quranLtr } from '../../ui/quranDirection';

const SPEEDS = RATES.map((r) => r.value);
// A bead is a full 44pt touch target, however small its dot.
const BEAD = 44;
const next = <T,>(list: readonly T[], value: T): T => list[(list.indexOf(value) + 1) % list.length];

/**
 * Jump, previous and next for the open surah. The player has no "go to ayah", so a jump starts
 * the chapter again at that ayah: inside the range being played it keeps that range, outside it
 * plays from there onward, and the Play choice becomes "from this ayah" so the button, the
 * Play row and a later repeat or speed change all agree with what is being heard.
 */
function useJump(chapter: number, verses: readonly Verse[] | undefined) {
  const reciterId = useReaderSettings((s) => s.reciterId);
  const reciterKind = useReaderSettings((s) => s.reciterKind);
  const reciterSource = useReaderSettings((s) => s.reciterSource);
  const ayahs = useRecitation(reciterId, chapter, reciterKind, reciterSource).data;
  const meta = useNowPlayingMeta(chapter);
  return (index: number) => {
    if (!ayahs || index < 0 || index >= ayahs.length) return;
    const player = usePlayer.getState();
    const key = ayahs[index].verseKey;
    const mine = player.chapter === chapter && player.range !== null;
    void haptics.select();
    if (mine && player.range && index >= player.range.first && index <= player.range.last) {
      void player.playChapter(chapter, ayahs, key, { range: 'custom', bounds: { custom: player.range }, meta });
      return;
    }
    const chosen = usePlayRange.getState().rangeFor(chapter);
    const custom = usePlayRange.getState().custom;
    const outsideCustom = chosen === 'custom' && (!custom || index < custom.first || index > custom.last);
    const range = mine || !chosen || chosen === 'surah' || outsideCustom ? 'from' : chosen;
    if (range === 'from' && chosen !== null && chosen !== 'from') usePlayRange.getState().choose('from');
    const bounds: RangeExtra = { custom: custom ?? undefined };
    if (range === 'page' && verses) bounds.pageRange = pageRangeOf(verses, index) ?? undefined;
    if ((range === 'juz' || range === 'hizb') && verses) bounds.stopAt = stopAtOf(verses, index, range);
    void player.playChapter(chapter, ayahs, key, { range, bounds, meta });
  };
}

/** The ayah on the stage: its words, the said one lit, and its meaning. */
function Stage({ verse }: { verse: Verse }) {
  const j = useJariya();
  const script = useReaderSettings((s) => s.script);
  const face = arabicFace(script);
  const said = useSaidWord(verse.verseKey, true);
  const size = 34 * face.sizeFactor;
  const meaning = verse.translations?.[0]?.text?.replace(/<[^>]+>/g, '') ?? '';
  return (
    <ScrollView style={styles.stage} contentContainerStyle={styles.stageContent} showsVerticalScrollIndicator={false}>
      <View testID="listen-ayah" accessible accessibilityLabel={verse.textUthmani} style={styles.words}>
        {verse.words
          .filter((w) => w.charType === 'word')
          .map((w) => {
            const on = said === w.position;
            return (
              <View
                key={w.position}
                testID={on ? 'listen-word-on' : undefined}
                style={[styles.word, on && { backgroundColor: withAlpha(j.accent, 0.16) }]}
              >
                <Text
                  maxFontSizeMultiplier={1.2}
                  style={{ fontFamily: face.family, fontSize: size, lineHeight: size * Math.max(face.lineRatio, 2.1), color: on ? j.accent : j.ink, writingDirection: 'rtl' }}
                >
                  {wordText(w, script)}
                </Text>
              </View>
            );
          })}
      </View>
      {meaning ? (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.meaning, { color: j.soft }]}>
          {meaning}
        </Text>
      ) : null}
    </ScrollView>
  );
}

export function ListenScreen() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const sheet = usePlaybackSheet();
  const chapter = usePlayRange((s) => s.chapter) ?? 0;
  const translationId = useReaderSettings((s) => s.translationId);
  const verses = useVerses(chapter, translationId).data;
  const jump = useJump(chapter, verses);
  const playingKey = usePlayer((s) => (s.chapter === chapter ? s.verseKey : null));
  const playing = usePlayer((s) => s.chapter === chapter && s.playing);
  const loading = usePlayer((s) => s.chapter === chapter && s.loading);
  const active = usePlayer((s) => (s.chapter === chapter ? s.range : null));
  const beads = useRef<FlatList<Verse>>(null);

  // When the recitation runs on into the next surah, follow it: otherwise the stage, the beads
  // and the button would stay on the surah that has finished.
  useEffect(
    () =>
      usePlayer.subscribe((now, before) => {
        const open = usePlayRange.getState().chapter;
        if (now.chapter !== null && now.chapter !== before.chapter && before.chapter === open) usePlayRange.getState().enterChapter(now.chapter);
      }),
    [],
  );

  const playingAt = verses && playingKey ? verses.findIndex((v) => v.verseKey === playingKey) : -1;
  const seenAt = verses ? verses.findIndex((v) => v.verseNumber === (visibleVerseNow() ?? 1)) : -1;
  const at = playingAt >= 0 ? playingAt : Math.max(seenAt, 0);
  const verse = verses?.[at];
  const count = verses?.length ?? 0;

  // Keep the current bead in view as the recitation moves on.
  // Ayah 1 sits on the right, as on the page. A right-to-left layout already starts there; a
  // left-to-right one lists the ayahs last to first (an inverted list paints nothing on iOS).
  const reversed = !I18nManager.isRTL;
  const beadData = useMemo(() => (reversed ? [...(verses ?? [])].reverse() : verses ?? []), [reversed, verses]);
  const shown = useRef(false);
  useEffect(() => {
    if (count === 0 || at >= count) return;
    // The first placement is a jump: a long surah would otherwise slide in from its last ayah.
    beads.current?.scrollToIndex({ index: reversed ? count - 1 - at : at, viewPosition: 0.5, animated: shown.current });
    shown.current = true;
  }, [at, count, reversed]);

  const repeat = sheet.prefs.repeatAyah;
  const rate = sheet.prefs.rate;
  const rangeLabel = RANGES.find((r) => r.value === sheet.range)?.label ?? '';
  const sleepLabel =
    sheet.sleepRemaining !== null
      ? copy.listenSleepLeft(sheet.sleepRemaining)
      : (SLEEP_TIMER_OPTIONS.find((o) => o.value === sheet.sleepTimer)?.label ?? '');

  // Repeat and speed are saved per learner, so a guest cannot change them here.
  const off = !sheet.canSetPrefs;
  const small = (label: string, text: string, onPress: () => void, testID: string) => (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off }}
      disabled={off}
      onPress={() => {
        void haptics.select();
        onPress();
      }}
      style={[styles.small, { borderColor: j.outline, opacity: off ? 0.35 : 1 }]}
    >
      <Text maxFontSizeMultiplier={1.2} style={[styles.smallText, { color: j.ink }]}>{text}</Text>
    </Pressable>
  );
  const step = (label: string, flip: boolean, to: number, testID: string) => {
    const disabled = to < 0 || to >= count;
    return (
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => jump(to)}
        style={[styles.step, { opacity: disabled ? 0.35 : 1 }]}
      >
        {flip ? <View style={[styles.stepBar, { backgroundColor: j.ink }]} /> : null}
        <View style={flip !== I18nManager.isRTL ? styles.flip : null}>
          <Icon name="play" color={j.ink} size={20} />
        </View>
        {flip ? null : <View style={[styles.stepBar, { backgroundColor: j.ink }]} />}
      </Pressable>
    );
  };
  const row = (label: string, value: string, onPress: () => void, testID: string, last = false) => (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      onPress={onPress}
      style={[styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: j.outline }]}
    >
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.rowLabel, { color: j.ink }]}>{label}</Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1} style={[styles.rowValue, { color: j.muted }]}>{value}</Text>
      <Icon name="chevron" color={j.muted} size={16} />
    </Pressable>
  );

  return (
    <View testID="listen-screen" style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]}>
      <View style={styles.header}>
        <Pressable testID="listen-close" accessibilityRole="button" accessibilityLabel={copy.listenClose} onPress={() => router.back()} hitSlop={8} style={[styles.close, { backgroundColor: j.tintFill }]}>
          <Icon name="close" color={j.tintInk} size={18} />
        </Pressable>
        <View style={styles.headerText}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1} style={[styles.title, { color: j.ink }]}>
            {sheet.surahName ?? copy.listen}
          </Text>
          {sheet.positionLine ? (
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1} style={[styles.sub, { color: j.muted }]}>{sheet.positionLine}</Text>
          ) : null}
        </View>
        <View style={styles.close} />
      </View>

      <View style={[styles.card, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
        {verse ? (
          <Stage verse={verse} />
        ) : (
          <Text style={[styles.meaning, { color: j.muted }]}>{copy.listenWaiting}</Text>
        )}
      </View>

      <View>
        <View style={[styles.thread, { backgroundColor: j.outline }]} />
        <FlatList
          ref={beads}
          testID="listen-beads"
          horizontal
          data={beadData}
          keyExtractor={(v) => v.verseKey}
          showsHorizontalScrollIndicator={false}
          getItemLayout={(_, index) => ({ length: BEAD, offset: BEAD * index, index })}
          onScrollToIndexFailed={() => {}}
          initialNumToRender={24}
          contentContainerStyle={[styles.beads, reversed && styles.beadsFromRight]}
          accessibilityLabel={copy.listenBeadsHint}
          renderItem={({ item, index: slot }) => {
            const index = reversed ? count - 1 - slot : slot;
            const here = index === at;
            const inRange = !active || (index >= active.first && index <= active.last);
            const done = playingAt >= 0 && index < at && inRange;
            const dot = here ? 26 : 12;
            return (
              <Pressable
                testID={`listen-bead-${item.verseNumber}`}
                accessibilityRole="button"
                accessibilityLabel={copy.ayahLabel(item.verseNumber)}
                accessibilityState={{ selected: here }}
                onPress={() => jump(index)}
                style={styles.bead}
              >
                <View
                  style={{
                    width: dot,
                    height: dot,
                    borderRadius: dot / 2,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: here ? j.accent : done ? j.gold : j.bg,
                    borderWidth: here || done ? 0 : 1.5,
                    borderColor: j.muted,
                    opacity: inRange ? 1 : 0.35,
                  }}
                >
                  {here ? <Text maxFontSizeMultiplier={1} style={[styles.beadText, { color: j.bg }]}>{item.verseNumber}</Text> : null}
                </View>
              </Pressable>
            );
          }}
        />
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.hint, { color: j.muted }]}>{copy.listenBeadsHint}</Text>
      </View>

      <View style={styles.transport}>
        {small(copy.listenRepeatValue(repeat), `×${repeat}`, () => sheet.choosePrefs({ repeatAyah: next(REPEAT_AYAH.map((r) => r.value), repeat) }), 'listen-repeat')}
        {step(copy.listenPrevious, true, at - 1, 'listen-previous')}
        <Pressable
          testID="listen-play"
          accessibilityRole="button"
          accessibilityLabel={sheet.primaryLabel}
          accessibilityState={{ disabled: sheet.primaryDisabled, busy: loading }}
          disabled={sheet.primaryDisabled}
          onPress={() => {
            void haptics.select();
            sheet.press();
          }}
          style={[styles.halo, { backgroundColor: withAlpha(j.accent, playing ? 0.18 : 0.08) }]}
        >
          <View style={[styles.play, { backgroundColor: j.buttonFill, opacity: sheet.primaryDisabled ? 0.5 : 1 }]}>
            <Icon name={playing ? 'pause' : 'play'} color={j.buttonInk} size={30} />
          </View>
        </Pressable>
        {step(copy.listenNext, false, at + 1, 'listen-next')}
        {sheet.canSetRate
          ? small(copy.listenSpeedValue(`${rate}×`), `${rate}×`, () => sheet.choosePrefs({ rate: next(SPEEDS, rate) }), 'listen-speed')
          : <View style={styles.small} />}
      </View>

      <View style={[styles.rows, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
        {row(copy.reciter, sheet.reciterName, () => router.push('/reader/reciter'), 'listen-reciter')}
        {row(copy.playRange, rangeLabel, () => router.push('/reader/playback'), 'listen-range')}
        {row(copy.sleepTimer, sleepLabel, () => sheet.setSleepTimer(next(SLEEP_TIMER_OPTIONS.map((o) => o.value), sheet.sleepTimer)), 'listen-sleep', true)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 16, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerText: { flex: 1, alignItems: 'center' },
  close: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 18, fontWeight: '700' },
  sub: { fontSize: 13, marginTop: 2 },
  card: { flex: 1, borderRadius: 28, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  stage: { flex: 1 },
  stageContent: { flexGrow: 1, justifyContent: 'center', padding: 20, gap: 14 },
  words: { ...quranLtr, flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'center', columnGap: 4 },
  word: { paddingHorizontal: 6, borderRadius: 12 },
  meaning: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  thread: { position: 'absolute', left: 0, right: 0, top: 21, height: 1.5 },
  beads: { paddingHorizontal: 8 },
  beadsFromRight: { flexGrow: 1, justifyContent: 'flex-end' },
  bead: { width: BEAD, height: 44, alignItems: 'center', justifyContent: 'center' },
  beadText: { fontSize: 11, fontWeight: '700' },
  hint: { fontSize: 12, textAlign: 'center', marginTop: 2 },
  transport: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  small: { width: 52, height: 44, borderRadius: 22, borderWidth: 1, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  smallText: { fontSize: 14, fontWeight: '700' },
  step: { width: 52, height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  stepBar: { width: 3, height: 16, borderRadius: 1.5 },
  flip: { transform: [{ scaleX: -1 }] },
  halo: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center' },
  play: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' },
  rows: { borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50 },
  rowLabel: { fontSize: 15, fontWeight: '600' },
  rowValue: { flex: 1, textAlign: 'right', fontSize: 14 },
});
