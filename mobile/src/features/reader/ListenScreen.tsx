import { QURAN_FAMILY, quranText } from '../../ui/QuranText';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, FlatList, I18nManager, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRecitation, useVerses } from '../../api/queries';
import type { Verse } from '../../api/types';
import { usePlayer, type RangeExtra } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { usePlayRange, visibleVerseNow } from '../../state/playRange';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { useA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Glass } from '../../ui/Glass';
import { Icon } from '../../ui/icons';
import { listenText } from './listenText';
import { parseListenCommand } from './listenVoice';
import { glowInkBox, glowInkPad } from './glowText';
import { withAlpha } from '../../theme/contrast';
import { pageRangeOf, stopAtOf } from './pageRange';
import { useReaderSettings } from './readerSettings';
import { useSaidWord } from './recitation';
import { arabicFace, wordText } from './script';
import { useNowPlayingMeta } from './useNowPlayingMeta';
import { RANGES, RATES, REPEAT_AYAH, SLEEP_TIMER_OPTIONS, usePlaybackSheet } from './usePlaybackSheet';
import { quranLtr } from '../../ui/quranDirection';
import { VoiceCommandSheet, voiceCommandsReady } from './VoiceCommandSheet';
import { useContentDimensions } from '../../ui/primitives/contentWidth';

const SPEEDS = RATES.map((r) => r.value);
// The narrowest a bar's slot gets. A short passage shares the width out; a long surah scrolls.
const MIN_SLOT = 28;
const BAR_GAP = 4;
const SIDE = 14;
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
  const jump = (index: number) => {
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
  /** Null until the recitation has loaded; then whether this reciter is timed word by word. */
  const wordTimed = ayahs ? ayahs.some((a) => a.segments.length > 0) : null;
  return { jump, wordTimed };
}

/** The ayah on the stage: its words, the said one lit, and its meaning. */
function Stage({ verse, boxed }: { verse: Verse; boxed: boolean }) {
  const j = useJariya();
  const script = useReaderSettings((s) => s.script);
  // The said word is lit the way the reader lights it (a box behind it, or its letters glowing),
  // always in Listen's own gold.
  const glowing = useReaderSettings((s) => s.highlightStyle) === 'glow';
  const glow = { color: j.ink, textShadowColor: j.gold, textShadowRadius: 12, textShadowOffset: { width: 0, height: 0 } };
  // Uthmani is drawn in the Mushaf's own face, so Listen looks like the page it is read from.
  const face = script === 'uthmani' ? { ...arabicFace(script), family: QURAN_FAMILY } : arabicFace(script);
  const said = useSaidWord(verse.verseKey, true);
  const size = 30 * face.sizeFactor;
  // Footnote markers such as `<sup foot_note=1>1</sup>` are left out, number and all, as the reader does.
  const meaning = verse.translations?.[0]?.text?.replace(/<sup[^>]*>[\s\S]*?<\/sup>/g, '').replace(/<[^>]+>/g, '').trim() ?? '';
  const inkPad = Math.ceil(size * 0.4);
  return (
    <ScrollView style={styles.stage} contentContainerStyle={styles.stageContent} showsVerticalScrollIndicator={false}>
      {/* A reciter followed ayah by ayah has no word to light, so the whole ayah is outlined. */}
      <View
        testID="listen-ayah"
        accessible
        accessibilityLabel={verse.textUthmani}
        style={[styles.words, boxed && styles.boxed, boxed && { borderColor: j.accent }]}
      >
        {verse.words
          .filter((w) => w.charType === 'word')
          .map((w) => {
            const on = said === w.position;
            const done = said !== null && w.position < said;
            return (
              <View
                key={w.position}
                testID={on ? 'listen-word-on' : undefined}
                style={[styles.word, on && !glowing && { backgroundColor: withAlpha(j.gold, 0.3) }, done && styles.wordDone]}
              >
                <Text
                  maxFontSizeMultiplier={1.2}
                  style={[
                    { fontFamily: face.family, fontSize: size, lineHeight: size * Math.max(face.lineRatio, 2.1), color: j.ink, writingDirection: 'rtl' },
                    // iOS cuts a word's ink at its own box; the pad (cancelled by the margin) keeps tall marks whole.
                    { paddingVertical: inkPad, marginVertical: -inkPad },
                    glowing && glowInkBox(glowInkPad(glow)),
                    on && glowing && glow,
                  ]}
                >
                  {script === 'uthmani' ? quranText(wordText(w, script)) : wordText(w, script)}
                </Text>
              </View>
            );
          })}
      </View>
      {meaning ? (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.meaning, { color: j.muted }]}>
          {meaning}
        </Text>
      ) : null}
    </ScrollView>
  );
}

const initialsOf = (name: string): string => {
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (parts[0][0] + last).toUpperCase();
};

export function ListenScreen() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const { reduceMotion } = useA11y();
  const { width } = useContentDimensions();
  const sheet = usePlaybackSheet();
  const chapter = usePlayRange((s) => s.chapter) ?? 0;
  const translationId = useReaderSettings((s) => s.translationId);
  const verses = useVerses(chapter, translationId).data;
  const { jump, wordTimed } = useJump(chapter, verses);
  const playingKey = usePlayer((s) => (s.chapter === chapter ? s.verseKey : null));
  const playing = usePlayer((s) => s.chapter === chapter && s.playing);
  const loading = usePlayer((s) => s.chapter === chapter && s.loading);
  const active = usePlayer((s) => (s.chapter === chapter ? s.range : null));
  const bars = useRef<FlatList<Verse>>(null);
  // The microphone is only offered where a spoken command can really be heard on this phone.
  const [voiceReady] = useState(voiceCommandsReady);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  // When the recitation runs on into the next surah, follow it: otherwise the stage, the bars
  // and the button would stay on the surah that has finished.
  useEffect(
    () =>
      usePlayer.subscribe((now, before) => {
        const open = usePlayRange.getState().chapter;
        if (now.chapter !== null && now.chapter !== before.chapter && before.chapter === open) usePlayRange.getState().enterChapter(now.chapter);
      }),
    [],
  );

  useEffect(() => {
    if (!note) return;
    AccessibilityInfo.announceForAccessibility(note);
    const timer = setTimeout(() => setNote(null), 2400);
    return () => clearTimeout(timer);
  }, [note]);

  const playingAt = verses && playingKey ? verses.findIndex((v) => v.verseKey === playingKey) : -1;
  const seenAt = verses ? verses.findIndex((v) => v.verseNumber === (visibleVerseNow() ?? 1)) : -1;
  const at = playingAt >= 0 ? playingAt : Math.max(seenAt, 0);
  const verse = verses?.[at];
  const count = verses?.length ?? 0;

  // Ayah 1 sits on the right, as on the page. A right-to-left layout already starts there; a
  // left-to-right one lists the ayahs last to first (an inverted list paints nothing on iOS).
  const reversed = !I18nManager.isRTL;
  const barData = useMemo(() => (reversed ? [...(verses ?? [])].reverse() : verses ?? []), [reversed, verses]);
  const stripWidth = Math.max(width - SIDE * 2, MIN_SLOT);
  const slot = count > 0 ? Math.max(MIN_SLOT, stripWidth / count) : MIN_SLOT;
  const slotOf = (index: number) => (reversed ? count - 1 - index : index);
  // A long surah opens with the current ayah in the middle, so its far end never shows first.
  const fits = Math.max(1, Math.floor(stripWidth / slot));
  const firstSlot = Math.max(0, Math.min(slotOf(at) - Math.floor(fits / 2), count - fits));
  // Keep the current bar in view as the recitation moves on.
  const shownFor = useRef<number | null>(null);
  useEffect(() => {
    if (count === 0 || at >= count) return;
    const index = reversed ? count - 1 - at : at;
    // The first placement is a jump: a long surah would otherwise slide in from its last ayah.
    bars.current?.scrollToIndex({ index, viewPosition: 0.5, animated: shownFor.current === chapter && !reduceMotion });
    shownFor.current = chapter;
  }, [at, count, reversed, chapter, reduceMotion]);

  const repeat = sheet.prefs.repeatAyah;
  const rate = sheet.prefs.rate;
  const rangeName = RANGES.find((r) => r.value === sheet.range)?.label ?? '';
  const page = sheet.range === 'page' && verses ? pageRangeOf(verses, at) : null;
  const rangeLabel = page && verses ? listenText.span(rangeName, verses[page.first].verseKey, verses[page.last].verseKey) : rangeName;
  const sleepLabel =
    sheet.sleepRemaining !== null
      ? copy.listenSleepLeft(sheet.sleepRemaining)
      : (SLEEP_TIMER_OPTIONS.find((o) => o.value === sheet.sleepTimer)?.label ?? '');

  // Repeat and speed are saved per learner, so a guest cannot change them here.
  const off = !sheet.canSetPrefs;

  /** Does what was said, and returns null; or returns the line that says nothing was changed. */
  const runVoice = (transcript: string): string | null => {
    const said = parseListenCommand(transcript);
    const missed = listenText.voiceMissedBody;
    if (!said || !verses || !verse) return missed;
    if (said.type === 'play') {
      if (sheet.primaryDisabled) return missed;
      if (!playing) sheet.press();
      setNote(listenText.saidPlaying(verse.verseKey));
    } else if (said.type === 'pause') {
      if (playing) usePlayer.getState().pause();
      setNote(listenText.saidPaused);
    } else if (said.type === 'next' || said.type === 'previous') {
      const to = said.type === 'next' ? at + 1 : at - 1;
      if (to < 0 || to >= count) return missed;
      jump(to);
      setNote(listenText.saidAyah(verses[to].verseKey));
    } else if (said.type === 'repeat') {
      if (off || !REPEAT_AYAH.some((r) => r.value === said.times)) return missed;
      sheet.choosePrefs({ repeatAyah: said.times as typeof repeat });
      setNote(listenText.saidRepeat(said.times));
    } else {
      if (off || !sheet.canSetRate) return missed;
      const slower = SPEEDS.filter((s) => s < rate).sort((a, b) => b - a)[0];
      const to = said.type === 'normalSpeed' ? SPEEDS.find((s) => s === 1) : slower;
      if (to === undefined) return missed;
      sheet.choosePrefs({ rate: to });
      setNote(said.type === 'normalSpeed' ? listenText.saidNormalSpeed : listenText.saidSpeed(to));
    }
    return null;
  };

  const small = (label: string, text: string, on: boolean, onPress: () => void, testID: string) => (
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
      style={[styles.small, { borderColor: on ? 'transparent' : j.outline, backgroundColor: on ? j.buttonFill : 'transparent', opacity: off ? 0.35 : 1 }]}
    >
      <Text maxFontSizeMultiplier={1.2} style={[styles.smallText, { color: on ? j.buttonInk : j.ink }]}>{text}</Text>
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
          <Icon name="play" color={j.ink} size={24} />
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
      <Icon name="chevron" color={j.muted} size={14} />
    </Pressable>
  );

  const ready = wordTimed === null ? null : wordTimed ? listenText.ready : listenText.readyAyahByAyah;

  return (
    <View testID="listen-screen" style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top + 6, paddingBottom: insets.bottom + 12 }]}>
      <View style={styles.header}>
        <Pressable testID="listen-close" accessibilityRole="button" accessibilityLabel={listenText.back} onPress={() => router.back()} style={styles.round}>
          <View style={styles.down}>
            <Icon name="chevron" color={j.ink} size={22} mirror={false} />
          </View>
        </Pressable>
        <View style={styles.headerText}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1} style={[styles.title, { color: j.ink }]}>
            {sheet.surahName ?? copy.listen}
          </Text>
          {verse ? (
            <Text testID="listen-where" maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1} style={[styles.sub, { color: j.muted }]}>
              {listenText.where(verse.verseKey, verse.pageNumber)}
            </Text>
          ) : null}
        </View>
        {voiceReady ? (
          <Pressable
            testID="listen-voice"
            accessibilityRole="button"
            accessibilityLabel={listenText.speak}
            onPress={() => {
              void haptics.select();
              setNote(null);
              setVoiceOpen(true);
            }}
            style={[styles.round, { backgroundColor: j.tintFill }]}
          >
            <Icon name="mic" color={j.accent} size={22} />
          </Pressable>
        ) : (
          <View style={styles.round} />
        )}
      </View>

      <View style={[styles.card, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
        {verse ? (
          <Stage verse={verse} boxed={playingAt >= 0 && wordTimed === false} />
        ) : (
          <Text style={[styles.meaning, { color: j.muted }]}>{copy.listenWaiting}</Text>
        )}
      </View>

      <View style={styles.reciter}>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.avatar, { backgroundColor: j.buttonFill }]}>
          <Text maxFontSizeMultiplier={1} style={[styles.avatarText, { color: j.buttonInk }]}>{initialsOf(sheet.reciterName)}</Text>
        </View>
        <View style={styles.reciterText}>
          <Text testID="listen-reciter-name" maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1} style={[styles.reciterName, { color: j.ink }]}>
            {sheet.reciterName}
          </Text>
          {ready ? (
            <View style={styles.readyLine}>
              <View style={[styles.readyDot, { backgroundColor: j.gold }]} />
              <Text testID="listen-ready" maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1} style={[styles.readyText, { color: j.muted }]}>{ready}</Text>
            </View>
          ) : null}
        </View>
        <Pressable
          testID="listen-reciter"
          accessibilityRole="button"
          accessibilityLabel={`${listenText.change}, ${copy.reciter}: ${sheet.reciterName}`}
          onPress={() => router.push('/reader/reciter')}
          style={[styles.change, { borderColor: j.outline }]}
        >
          <Text maxFontSizeMultiplier={1.2} style={[styles.changeText, { color: j.ink }]}>{listenText.change}</Text>
        </Pressable>
      </View>

      <View>
        {/* One stop for a screen reader: swipe up or down moves ayah by ayah. */}
        <View
          testID="listen-bars-adjust"
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={listenText.barsHint}
          accessibilityValue={verse ? { min: 1, max: count, now: at + 1, text: copy.ayahLabel(verse.verseNumber) } : undefined}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(event) => {
            if (event.nativeEvent.actionName === 'increment') jump(at + 1);
            if (event.nativeEvent.actionName === 'decrement') jump(at - 1);
          }}
          style={styles.strip}
        >
          {count > 0 ? (
            <FlatList
              key={chapter}
              ref={bars}
              testID="listen-bars"
              horizontal
              data={barData}
              keyExtractor={(v) => v.verseKey}
              showsHorizontalScrollIndicator={false}
              getItemLayout={(_, index) => ({ length: slot, offset: slot * index, index })}
              initialScrollIndex={firstSlot}
              onScrollToIndexFailed={() => {}}
              initialNumToRender={fits + 2}
              renderItem={({ item, index: place }) => {
                const index = reversed ? count - 1 - place : place;
                const here = index === at;
                const inRange = !active || (index >= active.first && index <= active.last);
                const done = playingAt >= 0 && index < at && inRange;
                return (
                  <Pressable
                    testID={`listen-bar-${item.verseNumber}`}
                    accessibilityRole="button"
                    accessibilityLabel={listenText.goToAyah(item.verseKey)}
                    accessibilityState={{ selected: here }}
                    onPress={() => jump(index)}
                    style={[styles.bar, { width: slot }]}
                  >
                    <View
                      style={{
                        alignSelf: 'stretch',
                        height: here ? 12 : 6,
                        borderRadius: here ? 6 : 3,
                        backgroundColor: here || done ? j.accent : j.outline,
                        opacity: here ? 1 : done ? 0.45 : inRange ? 1 : 0.35,
                      }}
                    />
                  </Pressable>
                );
              }}
            />
          ) : null}
        </View>
        {verses && count > 0 ? (
          <View style={styles.ends}>
            <Text maxFontSizeMultiplier={1.2} style={[styles.hint, { color: j.muted }]}>{verses[count - 1].verseKey}</Text>
            <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={[styles.hint, styles.hintMiddle, { color: j.muted }]}>{listenText.barsHint}</Text>
            <Text maxFontSizeMultiplier={1.2} style={[styles.hint, { color: j.muted }]}>{verses[0].verseKey}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.transport}>
        {small(copy.listenRepeatValue(repeat), `×${repeat}`, repeat > 1, () => sheet.choosePrefs({ repeatAyah: next(REPEAT_AYAH.map((r) => r.value), repeat) }), 'listen-repeat')}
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
          style={[styles.play, { backgroundColor: j.buttonFill, opacity: sheet.primaryDisabled ? 0.5 : 1 }]}
        >
          <Icon name={playing ? 'pause' : 'play'} color={j.buttonInk} size={30} />
        </Pressable>
        {step(copy.listenNext, false, at + 1, 'listen-next')}
        {sheet.canSetRate
          ? small(copy.listenSpeedValue(`${rate}×`), `${rate}×`, false, () => sheet.choosePrefs({ rate: next(SPEEDS, rate) }), 'listen-speed')
          : <View style={styles.small} />}
      </View>

      <Glass kind="card" radius={24}>
        {row(copy.playRange, rangeLabel, () => router.push('/reader/playback'), 'listen-range')}
        {row(copy.sleepTimer, sleepLabel, () => sheet.setSleepTimer(next(SLEEP_TIMER_OPTIONS.map((o) => o.value), sheet.sleepTimer)), 'listen-sleep', true)}
      </Glass>

      {note ? (
        <View pointerEvents="none" style={[styles.noteWrap, { top: insets.top + 66 }]}>
          <View testID="listen-note" accessibilityLiveRegion="polite" style={[styles.note, { backgroundColor: j.ink }]}>
            <Icon name="mic" color={j.bg} size={18} />
            <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={[styles.noteText, { color: j.bg }]}>{note}</Text>
          </View>
        </View>
      ) : null}
      {voiceOpen ? (
        <VoiceCommandSheet
          autoStart
          groups={off ? listenText.voiceGroups.slice(0, 1) : listenText.voiceGroups}
          onClose={() => setVoiceOpen(false)}
          onCommand={runVoice}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: SIDE, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  headerText: { flex: 1, alignItems: 'center', gap: 1 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  down: { transform: [{ rotate: '90deg' }] },
  title: { fontSize: 15, fontWeight: '700' },
  sub: { fontSize: 12 },
  card: { flex: 1, borderRadius: 28, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  stage: { flex: 1 },
  stageContent: { flexGrow: 1, justifyContent: 'center', paddingVertical: 24, paddingHorizontal: 14, gap: 14 },
  words: { ...quranLtr, flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'center', columnGap: 2 },
  boxed: { borderWidth: 1.5, borderRadius: 16, paddingVertical: 6, paddingHorizontal: 8 },
  word: { paddingHorizontal: 3, borderRadius: 10 },
  wordDone: { opacity: 0.45 },
  meaning: { fontSize: 14, lineHeight: 21, textAlign: 'center' },
  reciter: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 16, fontWeight: '700' },
  reciterText: { flex: 1, minWidth: 0, gap: 3 },
  reciterName: { fontSize: 16, fontWeight: '700' },
  readyLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  readyDot: { width: 8, height: 8, borderRadius: 4 },
  readyText: { flex: 1, fontSize: 12 },
  change: { height: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  changeText: { fontSize: 13, fontWeight: '600' },
  strip: { height: 44 },
  bar: { height: 44, paddingHorizontal: BAR_GAP / 2, justifyContent: 'center' },
  // Pinned like the bars: the first ayah's number is on the right in every interface language.
  ends: { ...quranLtr, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  hint: { fontSize: 12 },
  hintMiddle: { flex: 1, textAlign: 'center' },
  transport: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6 },
  small: { width: 64, height: 44, borderRadius: 22, borderWidth: 1, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  smallText: { fontSize: 13, fontWeight: '600' },
  step: { width: 56, height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  stepBar: { width: 3, height: 18, borderRadius: 1.5 },
  flip: { transform: [{ scaleX: -1 }] },
  play: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 14 },
  rowLabel: { fontSize: 14, fontWeight: '600' },
  rowValue: { flex: 1, textAlign: 'right', fontSize: 14 },
  noteWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  note: { maxWidth: 320, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 11, paddingHorizontal: 16, borderRadius: 22 },
  noteText: { fontSize: 14, fontWeight: '600' },
});
