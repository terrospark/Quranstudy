import { router, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Platform, StyleSheet, Text, View, useWindowDimensions, type GestureResponderEvent } from 'react-native';
import Animated, { FlipInYLeft } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVersesByPage } from '../../api/queries';
import { copy } from '../../copy';
import { getMushafStyle } from '../reader/mushafStyles';
import { useQcfPageFont } from '../reader/qcfFont';
import { useReaderSettings } from '../reader/readerSettings';
import { useA11y } from '../../ui/a11y';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { ReciteControls, type DockAyah } from './controls/ReciteControls';
import { RecitePage } from './page/RecitePage';
import { recitePageModel } from './page/recitePageModel';
import { ReciteThread } from './page/ReciteThread';
import { reciteBlocked, openPhoneSettings } from './ReciteWords';
import { marksOf, replayDelays } from './reciteMarks';
import { canPeekAt, reciteStatusLine } from './reciteStatus';
import { passageIdOf, useRecitedToday } from './recitedToday';
import type { RecitePassage } from './useRecitePassage';
import { useReciteSession, type ReciteWord } from './useReciteSession';

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const arabicNumber = (n: number) => String(n).replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)]!);

/** Room the floating controls take above and below the page. */
const TOP_CHROME = 58;
const BOTTOM_CHROME = 104;
const THREAD_HEIGHT = 64;
const FALLBACK_FAMILY = 'UthmanicHafs';

/** Where each ayah's first word falls in the passage. */
function ayahStartsOf(passage: RecitePassage): number[] {
  const starts: number[] = [];
  passage.ayat.reduce((n, a) => {
    starts.push(n);
    return n + a.words.length;
  }, 0);
  return starts;
}

/** Replay shows the recitation again word by word; words not reached yet are hidden. */
function replayWords(words: readonly ReciteWord[], at: number): ReciteWord[] {
  return words.map((w, i) => (i < at ? w : i === at ? { ...w, state: 'current' } : { ...w, state: 'hidden' }));
}

/**
 * Reciting on the page: the printed mushaf page, writing itself as the learner recites from memory.
 * The listening session lives only here, so the Memorize tab never prepares the microphone or model.
 */
export function ReciteScreen({ passage }: { passage: RecitePassage }) {
  const focused = useIsFocused();
  const view = useReciteSession(passage, focused);
  const reduced = useA11y().reduceMotion;
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const style = getMushafStyle(useReaderSettings((s) => s.mushafStyle));
  const accent = style.medallion;

  // The page holding the word to say next (the last page once finished).
  const firstPage = passage.ayat[0]?.words[0]?.page ?? 1;
  const allWords = useMemo(() => passage.ayat.flatMap((a) => a.words), [passage]);
  const ayahStarts = useMemo(() => ayahStartsOf(passage), [passage]);
  const page = allWords[Math.min(view.said, allWords.length - 1)]?.page ?? firstPage;
  const { data: verses } = useVersesByPage(page);
  const family = useQcfPageFont(page, true);
  const model = useMemo(() => (verses ? recitePageModel(verses, page, passage) : null), [verses, page, passage]);

  const marks = useMemo(() => marksOf(view.words), [view.words]);
  const status = reciteStatusLine(view, view.words, marks);
  const canPeek = canPeekAt(view, view.words);

  // Peek: hold to see the next word faintly; letting go counts it as help.
  const [peeking, setPeeking] = useState(false);
  const onPeekIn = useCallback((_e: GestureResponderEvent) => setPeeking(true), []);
  const { peek } = view;
  const onPeekOut = useCallback(
    (_e: GestureResponderEvent) => {
      setPeeking(false);
      peek();
    },
    [peek],
  );

  // A thread mark points at its word on the page.
  const [pulse, setPulse] = useState<{ index: number; n: number } | null>(null);
  const onFocusMark = useCallback((index: number) => setPulse((p) => ({ index, n: (p?.n ?? 0) + 1 })), []);

  // Replay: one timer chain; one cell redraws per step.
  const [replayAt, setReplayAt] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopReplay = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  useEffect(() => stopReplay, [stopReplay]);
  useEffect(() => {
    if (!focused) stopReplay();
  }, [focused, stopReplay]);
  const { words } = view;
  const onWatch = useCallback(() => {
    stopReplay();
    const delays = replayDelays(words);
    const step = (i: number) => {
      setReplayAt(i);
      if (i >= words.length) {
        timer.current = null;
        setReplayAt(null);
        return;
      }
      timer.current = setTimeout(() => step(i + 1), delays[i]);
    };
    step(0);
  }, [words, stopReplay]);
  const shownWords = useMemo(() => (replayAt === null ? view.words : replayWords(view.words, replayAt)), [view.words, replayAt]);

  // Save today's result once, when the passage is finished.
  const save = useRecitedToday((s) => s.save);
  const saved = useRef(false);
  useEffect(() => {
    if (!view.complete || saved.current) return;
    saved.current = true;
    save({ passageId: passageIdOf(passage), marks, total: view.total, ayahStarts });
  }, [view.complete, view.total, marks, passage, ayahStarts, save]);

  // VoiceOver reads the live region on Android; on iOS the status is announced.
  useEffect(() => {
    if (Platform.OS === 'ios' && focused) AccessibilityInfo.announceForAccessibility(status);
  }, [status, focused]);

  const { toggle, restart, complete } = view;
  const onStar = useCallback(() => {
    stopReplay();
    setReplayAt(null);
    if (complete) {
      saved.current = false;
      restart();
    } else toggle();
  }, [complete, restart, toggle, stopReplay]);
  const onClose = useCallback(() => router.back(), []);
  const onStyle = useCallback(() => router.push('/mushaf-style'), []);

  const dock = useMemo(
    (): DockAyah[] =>
      passage.ayat.map((a, i) => {
        const start = ayahStarts[i]!;
        const state = view.said >= start + a.words.length ? 'done' : view.said >= start ? 'current' : 'todo';
        return { key: a.verseKey, label: arabicNumber(a.number), state };
      }),
    [passage, ayahStarts, view.said],
  );

  const recitedText = useMemo(
    () =>
      view.words
        .filter((w) => w.state === 'said' || w.state === 'helped')
        .map((w) => w.text)
        .join(' '),
    [view.words],
  );

  const pageW = Math.min(winW - 20, 560);
  const pageH = winH - insets.top - insets.bottom - TOP_CHROME - BOTTOM_CHROME - (view.complete ? THREAD_HEIGHT : 0);
  const blocked = reciteBlocked(view.support);

  return (
    <View testID="recite-screen" style={[styles.root, { backgroundColor: style.page }]}>
      <View style={{ height: insets.top + TOP_CHROME }} />
      {view.support === 'checking' || !model ? (
        <View accessible accessibilityRole="progressbar" accessibilityLabel={copy.grammarLoading} style={styles.center}>
          <ActivityIndicator color={style.muted} />
        </View>
      ) : blocked ? (
        <View style={[styles.center, styles.blocked]}>
          <Text style={[styles.blockedText, { color: style.ink }]}>{blocked}</Text>
          {view.support === 'denied' ? <ActionButton label={copy.reciteOpenSettings} variant="filled" icon="settings" onPress={openPhoneSettings} /> : null}
          <ActionButton label={copy.nextUpReviewCta} variant="tinted" onPress={onClose} />
        </View>
      ) : (
        <View style={styles.center}>
          <Animated.View key={page} entering={reduced ? undefined : FlipInYLeft.duration(600)}>
            <RecitePage
              model={model}
              words={shownWords}
              style={style}
              family={family}
              fallbackFamily={FALLBACK_FAMILY}
              width={pageW}
              height={Math.max(pageH, 240)}
              tries={view.tries}
              peeking={peeking}
              gild={replayAt === null}
              pulse={pulse}
              header={passage.surahName}
              reduced={reduced}
              accessibilityLabel={copy.recitePageLabel(page, recitedText)}
            />
          </Animated.View>
          {view.complete ? (
            <View style={{ height: THREAD_HEIGHT, width: pageW }}>
              <ReciteThread
                words={view.words}
                marks={marks}
                width={pageW}
                rule={style.rule}
                accent={accent}
                ink={style.ink}
                drawIn
                reduced={reduced}
                onFocus={onFocusMark}
              />
            </View>
          ) : null}
        </View>
      )}
      <ReciteControls
        status={blocked ? '' : status}
        listening={view.listening}
        finished={view.complete && replayAt === null}
        canPeek={canPeek && !blocked}
        ayat={dock}
        ink={style.ink}
        accent={accent}
        dark={style.isDark}
        reduced={reduced}
        onClose={onClose}
        onStar={onStar}
        onStyle={onStyle}
        onPeekIn={onPeekIn}
        onPeekOut={onPeekOut}
        onWatch={onWatch}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'flex-start' },
  blocked: { justifyContent: 'center', gap: 12, paddingHorizontal: 28 },
  blockedText: { fontSize: 17, textAlign: 'center', lineHeight: 24 },
});
