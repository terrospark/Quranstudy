import { useIsFocused, useNavigation, type NativeStackNavigationProp } from 'expo-router';
import { router } from '../../navigation/router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import Animated, { FlipInYLeft } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { versesByPageQuery } from '../../api/queries';
import { queryClient } from '../../api/queryClient';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { Icon } from '../../ui/icons';
import { useMushafStyle } from '../reader/mushafStyles';
import { ensureQcfFont, useQcfPageFont } from '../reader/qcfFont';
import { ErrorCard } from '../../ui/ErrorCard';
import { useReaderSettings } from '../reader/readerSettings';
import { useA11y } from '../../ui/a11y';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { ReciteControls, type DockAyah } from './controls/ReciteControls';
import { PageSkeleton } from './page/PageSkeleton';
import { RecitePage } from './page/RecitePage';
import { passagePages, recitePageModel, type PageModel } from './page/recitePageModel';
import { ReciteThread } from './page/ReciteThread';
import { reciteBlocked, openPhoneSettings } from './ReciteWords';
import { marksOf, replayDelays } from './reciteMarks';
import { canPeekAt, reciteStatusLine } from './reciteStatus';
import { passageIdOf, useRecitedToday } from './recitedToday';
import type { RecitePassage } from './useRecitePassage';
import { useReciteSession, type ReciteWord } from './useReciteSession';
import { useContentDimensions } from '../../ui/primitives/contentWidth';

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
  const opened = useOpened();
  const view = useReciteSession(passage, focused);
  const reduced = useA11y().reduceMotion;
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useContentDimensions();
  const style = useMushafStyle(useReaderSettings((s) => s.mushafStyle));
  const accent = style.medallion;

  const blocked = reciteBlocked(view.support);
  const firstPage = passage.ayat[0]?.words[0]?.page ?? 1;
  const allWords = useMemo(() => passage.ayat.flatMap((a) => a.words), [passage]);
  const ayahStarts = useMemo(() => ayahStartsOf(passage), [passage]);

  // A thread mark points at its word on the page.
  const [pulse, setPulse] = useState<{ index: number; n: number } | null>(null);
  const onFocusMark = useCallback((index: number) => setPulse((p) => ({ index, n: (p?.n ?? 0) + 1 })), []);

  // Replay walks the words again; one timer chain, one cell redraws per step.
  const [replayAt, setReplayAt] = useState<number | null>(null);

  // The page shown holds the word being replayed, else the mark just pressed, else the word to say next.
  const at = replayAt ?? (view.complete ? pulse?.index : undefined) ?? view.said;
  const page = allWords[Math.min(at, allWords.length - 1)]?.page ?? firstPage;
  // The page turns (flips) only once the learner has moved off the first page, never while the screen opens.
  const [turned, setTurned] = useState(false);
  if (!turned && page !== firstPage) setTurned(true);

  // Every page of the passage is fetched (and its font loaded) up front, so turning the page never waits.
  useEffect(() => {
    if (blocked) return;
    for (const p of passagePages(passage)) {
      void queryClient.prefetchQuery(versesByPageQuery(p)).catch(() => undefined);
      void ensureQcfFont(p);
    }
  }, [passage, blocked]);
  const verses = useQuery({ ...versesByPageQuery(page), enabled: !blocked });
  const family = useQcfPageFont(page, !blocked);
  const fresh = useMemo(() => (verses.data ? recitePageModel(verses.data, page, passage) : null), [verses.data, page, passage]);
  // Until the next page is ready, the last one stays (no spinner mid-recitation).
  const [kept, setKept] = useState<PageModel | null>(fresh);
  if (fresh && fresh !== kept) setKept(fresh);
  const model = fresh ?? kept;

  const marks = useMemo(() => marksOf(view.words), [view.words]);
  const status = reciteStatusLine(view, view.words, marks);
  const canPeek = canPeekAt(view, view.words);

  // Peek: hold to see the next word faintly; letting go counts it as help. A peek belongs to the word it
  // started on: if the learner says that word mid-hold, the peek ends and nothing is counted.
  const said = useRef(view.said);
  useEffect(() => {
    said.current = view.said;
  }, [view.said]);
  const peekFrom = useRef<number | null>(null);
  const [peekAt, setPeekAt] = useState<number | null>(null);
  const peeking = canPeek && peekAt === view.said;
  const onPeekIn = useCallback((_e: GestureResponderEvent) => {
    peekFrom.current = said.current;
    setPeekAt(said.current);
  }, []);
  const { peek } = view;
  const onPeekOut = useCallback(
    (_e: GestureResponderEvent) => {
      const from = peekFrom.current;
      peekFrom.current = null;
      setPeekAt(null);
      if (from !== null && from === said.current) peek();
    },
    [peek],
  );

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopReplay = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  useEffect(() => stopReplay, [stopReplay]);
  // Leaving mid-replay ends it, so coming back shows the finished page and its Watch button.
  const [wasFocused, setWasFocused] = useState(focused);
  if (wasFocused !== focused) {
    setWasFocused(focused);
    if (!focused) setReplayAt(null);
  }
  useEffect(() => {
    if (!focused) stopReplay();
  }, [focused, stopReplay]);
  // The replay reads the words when it starts, so the Watch button keeps one identity per session.
  const words = useRef(view.words);
  useEffect(() => {
    words.current = view.words;
  }, [view.words]);
  const onWatch = useCallback(() => {
    stopReplay();
    const all = words.current;
    const delays = replayDelays(all);
    const step = (i: number) => {
      setReplayAt(i);
      if (i >= all.length) {
        timer.current = null;
        setReplayAt(null);
        return;
      }
      timer.current = setTimeout(() => step(i + 1), delays[i]);
    };
    step(0);
  }, [stopReplay]);
  const shownWords = useMemo(() => (replayAt === null ? view.words : replayWords(view.words, replayAt)), [view.words, replayAt]);

  // Save today's result once, when the passage is finished.
  const save = useRecitedToday((s) => s.save);
  const saved = useRef(false);
  useEffect(() => {
    if (!view.complete || saved.current) return;
    saved.current = true;
    void haptics.success();
    save({ passageId: passageIdOf(passage), marks, total: view.total, ayahStarts });
  }, [view.complete, view.total, marks, passage, ayahStarts, save]);

  // On iOS the status is announced. While the microphone is open, only a stumble is spoken (anything more
  // would talk over the recitation and be heard by the listener).
  const stuck = view.words.some((w) => w.state === 'retry' || w.state === 'correcting');
  const spoken = blocked ?? (view.listening && !stuck ? null : status);
  useEffect(() => {
    if (Platform.OS === 'ios' && focused && spoken) AccessibilityInfo.announceForAccessibility(spoken);
  }, [spoken, focused]);

  const { toggle, restart, complete } = view;
  const onStar = useCallback(() => {
    stopReplay();
    setReplayAt(null);
    setPulse(null);
    setPeekAt(null);
    void haptics.select();
    if (complete) {
      saved.current = false;
      restart();
    } else toggle();
  }, [complete, restart, toggle, stopReplay]);
  const onClose = useCallback(() => router.back(), []);
  const onReview = useCallback(() => router.replace('/review'), []);
  const onStyle = useCallback(() => router.push('/mushaf-style'), []);

  // The ayah holding the next word (ayat.length once all are said): the dock changes only when it does.
  const ayahAt = view.said >= view.total ? passage.ayat.length : ayahStarts.findLastIndex((s) => view.said >= s);
  const dock = useMemo(
    (): DockAyah[] =>
      passage.ayat.map((a, i) => ({
        key: a.verseKey,
        label: arabicNumber(a.number),
        state: i < ayahAt ? 'done' : i === ayahAt ? 'current' : 'todo',
      })),
    [passage, ayahAt],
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

  return (
    <View testID="recite-screen" style={[styles.root, { backgroundColor: style.page }]}>
      <View style={{ height: insets.top + TOP_CHROME }} />
      {blocked ? (
        <View style={[styles.center, styles.blocked]}>
          <View style={[styles.blockedMark, { borderColor: style.rule }]}>
            <Icon name="mic" color={style.muted} size={30} />
          </View>
          <Text style={[styles.blockedText, { color: style.ink }]}>{blocked}</Text>
          {view.support === 'denied' ? <ActionButton label={copy.reciteOpenSettings} variant="filled" icon="settings" onPress={openPhoneSettings} /> : null}
          <ActionButton label={copy.nextUpReviewCta} variant="tinted" onPress={onReview} />
        </View>
      ) : !model && verses.isError ? (
        <View style={[styles.center, styles.blocked]}>
          <ErrorCard error={verses.error} onRetry={() => void verses.refetch()} />
        </View>
      ) : view.support === 'checking' || !model ? (
        <View style={styles.center}>
          <PageSkeleton style={style} width={pageW} height={Math.max(pageH, 240)} reduced={reduced} />
        </View>
      ) : (
        <View style={styles.center}>
          <Animated.View key={page} entering={reduced || !turned ? undefined : FlipInYLeft.duration(600)}>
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
              gild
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
        hushed={view.listening && !stuck}
        listening={view.listening}
        finished={view.complete && replayAt === null}
        canPeek={canPeek && !blocked}
        canStart={!blocked && model !== null}
        ayat={dock}
        ink={style.ink}
        accent={accent}
        dark={style.isDark}
        reduced={reduced}
        ready={opened}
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

/** Longest the open transition is waited for, should its end never be reported. */
const OPEN_FALLBACK_MS = 700;

/** True once the screen has finished sliding in. */
function useOpened(): boolean {
  const navigation = useNavigation<NativeStackNavigationProp<Record<string, object | undefined>>>();
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    if (opened) return;
    const done = () => setOpened(true);
    const timer = setTimeout(done, OPEN_FALLBACK_MS);
    const off = navigation.addListener('transitionEnd', (e) => {
      if (!e.data?.closing) done();
    });
    return () => {
      clearTimeout(timer);
      off();
    };
  }, [navigation, opened]);
  return opened;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'flex-start' },
  blocked: { justifyContent: 'center', gap: 12, paddingHorizontal: 28 },
  blockedText: { fontSize: 17, textAlign: 'center', lineHeight: 24 },
  blockedMark: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
});
