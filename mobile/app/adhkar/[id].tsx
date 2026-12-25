import { memo, useCallback, type ComponentRef, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useKeepAwake } from 'expo-keep-awake';
import { useLocalSearchParams } from 'expo-router';
import { router } from '../../src/navigation/router';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { copy } from '../../src/copy';
import { useActiveLearnerId, useMarkAdhkar } from '../../src/api/queries';
import { EightPointStar, FilledStar, PrayerGuard } from '../../src/features/adhkar/AdhkarCard';
import { dhikrAudioUrl, refreshAdhkarAudio } from '../../src/features/adhkar/audioSource';
import { SwipePages } from '../../src/features/adhkar/SwipePages';
import type { SwipeTurn } from '../../src/features/adhkar/swipe';
import { ClosingLeaf, closingHeading } from '../../src/features/adhkar/ClosingLeaf';
import { counterLabel } from '../../src/features/adhkar/BeadCounter';
import { atMilestone } from '../../src/features/adhkar/counting';
import { CounterDock } from '../../src/features/adhkar/CounterDock';
import { DhikrPage } from '../../src/features/adhkar/DhikrPage';
import { copyToClipboard, shareDhikrImage } from '../../src/features/adhkar/shareDhikr';
import { ShareSheet } from '../../src/features/adhkar/ShareSheet';
import { dhikrShareText } from '../../src/features/adhkar/shareText';
import { AudioDock, dockState } from '../../src/features/adhkar/AudioDock';
import { useDhikrAudio, type DhikrTrack } from '../../src/features/adhkar/dhikrAudio';
import { PageBeads, PortalButton } from '../../src/features/adhkar/ornament';
import { halfOf, SlotChooser, type ChapterHalf } from '../../src/features/adhkar/SlotChooser';
import { UndoBar } from '../../src/features/adhkar/UndoBar';
import { adhkarDay, adhkarSlotsFor, CH_MORNING_EVENING, chapterById, chapterTitleEn, counterState, firstOpenIndex, slotByClock, slotFor, stepsFor, visibleItems } from '../../src/features/adhkar/logic';
import type { AdhkarSlot, HisnChapter } from '../../src/features/adhkar/types';
import { useOwnPrayer } from '../../src/features/adhkar/useAdhkarCard';
import { BOOK_TEXT, bookTextLine } from '../../src/features/adhkar/bookFace';
import { HeaderIconButton } from '../../src/features/settings/SettingsParts';
import { haptics } from '../../src/haptics';
import { isRtl } from '../../src/i18n/language';
import { useLanguageCode } from '../../src/i18n/store';
import { nextTextSize, TEXT_SIZES } from '../../src/features/adhkar/textSize';
import { meaningShown, progressKey, translitShown, useAdhkar } from '../../src/state/adhkar';
import { useHydrated } from '../../src/state/useHydrated';
import { radius, size, space, text } from '../../src/theme/scale';
import { useJariya } from '../../src/theme/theme';
import { MAX_FONT_SCALE, numeric, type as typeTokens } from '../../src/theme/type';
import { useA11y } from '../../src/ui/a11y';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { Icon, type IconName } from '../../src/ui/icons';
import { ScreenStatusBar } from '../../src/ui/ScreenStatusBar';

/** A finished dhikr stays on screen this long, so the full ring is seen, before the page turns. */
const ADVANCE_MS = 400;
/**
 * After a page turns by itself, a tap is ignored this long: the thumb that finished the last dhikr
 * is still coming down on the counter, which now belongs to the next dhikr. Turning the page by
 * hand (Previous, Next, a swipe) is the Learner's own and starts no such guard.
 */
const TAP_GUARD_MS = 600;
const AR_TITLE = 20;

/**
 * Rendered only while the chapter is read aloud, so the screen stays lit for as long as the voice
 * turns the pages and is let go the moment it stops or the Learner leaves.
 */
function KeepAwakeWhileReading() {
  useKeepAwake('jariya-adhkar-play-all');
  return null;
}

const leave = () => (router.canGoBack() ? router.back() : router.replace('/today'));

/**
 * The way back, pointing the way the interface language reads. The screen sets its direction from
 * the language too, so both agree right after a language switch, before a restart flips the
 * native layout (which `Icon`'s own mirroring would follow).
 */
function BackButton() {
  const rtl = isRtl(useLanguageCode());
  return <HeaderIconButton testID="adhkar-back" icon={rtl ? 'chevron' : 'back'} mirror={false} label={copy.adhkar.back} onPress={leave} />;
}

/**
 * One chapter of Ḥiṣn al-Muslim, a dhikr to a page, with the bead counter under it. Opened from
 * the book (no slot: the whole chapter) or from the Today card (with the slot it suggested). An id
 * the book does not hold gets a calm page with the way back, never a crash.
 */
export default function AdhkarChapter() {
  const params = useLocalSearchParams<{ id?: string | string[]; slot?: string | string[] }>();
  const raw = params.id;
  const chapter = typeof raw === 'string' && /^\d+$/.test(raw) ? chapterById(Number(raw)) : undefined;
  if (!chapter) return <NotFound />;
  const asked = typeof params.slot === 'string' ? params.slot : undefined;
  const slot = slotFor(chapter.id, asked);
  // Chapter 27 holds both halves of the day: opened with no slot it starts at the half the clock
  // says, with a choice of Morning, Evening or All (`slot=all`) under the header.
  const chooser = chapter.id === CH_MORNING_EVENING;
  const preset = chooser && slot === null && asked !== 'all';
  return (
    <PrayerGuard
      key={`${chapter.id}:${slot ?? (chooser && asked === 'all' ? 'all' : '')}`}
      fallback={<WithoutPrayer chapter={chapter} slot={slot} preset={preset} chooser={chooser} />}
    >
      <WithPrayer chapter={chapter} slot={slot} preset={preset} chooser={chooser} />
    </PrayerGuard>
  );
}

/** What a chapter opens with: the slot asked for, and whether the clock is to choose one (chapter 27 asked for none). */
interface PageOpening {
  chapter: HisnChapter;
  slot: AdhkarSlot | null;
  preset: boolean;
  chooser: boolean;
}

/**
 * The adhkar day is fixed when the chapter opens, from the same honest prayer times as the Today
 * card (so both count the same progress), and kept until the screen is opened again: a chapter
 * open across Fajr keeps counting where it began.
 */
function WithPrayer({ chapter, slot, preset, chooser }: PageOpening) {
  const { times, now } = useOwnPrayer();
  const [day] = useState(() => adhkarDay(now, times));
  const [opened] = useState(() => (preset ? slotByClock(times, now) : slot));
  return <AfterStorage chapter={chapter} slot={opened} day={day} chooser={chooser} />;
}

/** The prayer data cannot be had: the calendar day, as the card's own fallback counts. */
function WithoutPrayer({ chapter, slot, preset, chooser }: PageOpening) {
  const [day] = useState(() => adhkarDay(new Date(), null));
  const [opened] = useState(() => (preset ? slotByClock(null, new Date()) : slot));
  return <AfterStorage chapter={chapter} slot={opened} day={day} chooser={chooser} />;
}

/**
 * The page the Learner was on comes from saved progress, and opening records the chapter; both
 * wait until the device has read what it saved (a cold deep link can land first), so nothing is
 * written over it and the chapter never flashes its first page. Until then: the bare screen.
 */
function AfterStorage(props: { chapter: HisnChapter; slot: AdhkarSlot | null; day: string; chooser: boolean }) {
  const read = useHydrated(useAdhkar);
  return read ? <ChapterView {...props} /> : <Waiting />;
}

function Waiting() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const rtl = isRtl(useLanguageCode());
  return (
    <View testID="adhkar-waiting" style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top, paddingBottom: insets.bottom, direction: rtl ? 'rtl' : 'ltr' }]}>
      <View style={styles.header}>
        <BackButton />
      </View>
    </View>
  );
}

const ChapterView = memo(function ChapterView({ chapter, slot, day, chooser }: { chapter: HisnChapter; slot: AdhkarSlot | null; day: string; chooser: boolean }) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const code = useLanguageCode();
  const ar = code === 'ar';
  const { reduceMotion } = useA11y();
  const key = progressKey(day, chapter.id, slot);
  const [items] = useState(() => visibleItems(chapter, slot));
  const progress = useAdhkar((s) => s.progress[key]);
  const showTranslit = translitShown(useAdhkar((s) => s.showTranslit), code);
  const setShowTranslit = useAdhkar((s) => s.setShowTranslit);
  const showMeaning = meaningShown(useAdhkar((s) => s.showMeaning), code);
  const setShowMeaning = useAdhkar((s) => s.setShowMeaning);
  const textSize = useAdhkar((s) => s.textSize);
  const setTextSize = useAdhkar((s) => s.setTextSize);
  const favourite = useAdhkar((s) => s.favourites.includes(chapter.id));
  const toggleFavourite = useAdhkar((s) => s.toggleFavourite);
  const resetChapter = useAdhkar((s) => s.resetChapter);
  const restoreChapter = useAdhkar((s) => s.restoreChapter);
  const last = items.length - 1;
  // One page past the last dhikr is the closing leaf.
  const closingAt = items.length;
  // The page being read, and which way the Learner travelled to reach it (0: it was simply there).
  const [at, setAt] = useState<{ index: number; travel: -1 | 0 | 1 }>(() => ({
    index: firstOpenIndex(items, slot, useAdhkar.getState().progress[key] ?? {}),
    travel: 0,
  }));
  const index = at.index;
  const move = useCallback(
    (next: number | ((current: number) => number)) =>
      setAt((cur) => {
        const wanted = typeof next === 'function' ? next(cur.index) : next;
        const to = Math.max(0, Math.min(closingAt, wanted));
        return to === cur.index ? cur : { index: to, travel: to > cur.index ? 1 : -1 };
      }),
    [closingAt],
  );

  useEffect(() => {
    useAdhkar.getState().opened(chapter.id);
  }, [chapter.id]);

  // The recordings: where they are is asked of the server now and then; each plays from the phone once heard.
  const audio = useAdhkar((s) => s.audio);
  const tracks = useMemo(
    () =>
      items.flatMap((i): DhikrTrack[] => {
        const url = dhikrAudioUrl(audio, i.id);
        return url ? [{ id: i.id, url }] : [];
      }),
    [items, audio],
  );
  const reading = useDhikrAudio((s) => s.all);
  useEffect(() => {
    void refreshAdhkarAudio();
    return () => useDhikrAudio.getState().close();
  }, []);
  // Reading the chapter through, the page follows the voice.
  useEffect(
    () =>
      useDhikrAudio.subscribe((s, before) => {
        if (s.current === null || s.current === before.current) return;
        const at = items.findIndex((i) => i.id === s.current);
        if (at >= 0) move(at);
      }),
    [items, move],
  );

  // The pending turn after a finished dhikr: one at a time, and gone when the page changes or the screen closes.
  const turn = useRef<(() => void) | null>(null);
  const cancelTurn = useCallback(() => {
    turn.current?.();
    turn.current = null;
  }, []);
  useEffect(() => cancelTurn, [index, cancelTurn]);

  // Counter taps are ignored until this moment (ms since epoch): set when a page turns by itself.
  const guardUntil = useRef(0);
  // What "Start again" cleared, kept a few seconds so it can be put back.
  const [undo, setUndo] = useState<{ snapshot: Record<number, number>; index: number } | null>(null);
  const dismissUndo = useCallback(() => setUndo(null), []);
  /** A page turned by the Learner's own hand: the counter answers at once. */
  const go = useCallback(
    (to: number) => {
      guardUntil.current = 0;
      move(to);
    },
    [move],
  );

  const closing = index === closingAt;

  // Reaching the closing leaf of the morning or evening adhkar ticks that slot on the day, once; all of chapter 27 ticks both.
  const learnerId = useActiveLearnerId();
  const { mutate: markAdhkar } = useMarkAdhkar(learnerId);
  const marked = useRef(false);
  useEffect(() => {
    if (!closing || marked.current || !learnerId) return;
    const slotsToMark = adhkarSlotsFor(chapter.id, slot);
    if (slotsToMark.length === 0) return;
    marked.current = true;
    for (const s of slotsToMark) markAdhkar(s);
  }, [closing, chapter.id, slot, learnerId, markAdhkar]);
  const item = items[Math.min(index, last)]!;

  // A page turned by hand (or by the counter) away from the dhikr sounding ends the recording.
  useEffect(() => {
    const sounding = useDhikrAudio.getState().current;
    if (sounding !== null && sounding !== item.id) useDhikrAudio.getState().stop();
  }, [item.id]);
  const track = tracks.find((t) => t.id === item.id) ?? null;
  // Sharing the dhikr on the page: its text to the clipboard, or a picture of its leaf.
  const leaf = useRef<ComponentRef<typeof View> | null>(null);
  const [sharing, setSharing] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const copyText = async () => {
    const ok = await copyToClipboard(
      dhikrShareText(item, { arabicInterface: ar, showTranslit, showMeaning, quranLabel: copy.adhkar.quranLabel, signature: copy.adhkar.shareSignature }),
    );
    if (ok) {
      void haptics.success();
      AccessibilityInfo.announceForAccessibility?.(copy.adhkar.shareCopied);
    }
    return ok;
  };
  const shareImage = async () => {
    setImageFailed(false);
    setSharing(false);
    // The leaf takes its footer for the photograph; give it a couple of frames to draw before it is taken.
    setCapturing(true);
    await new Promise<void>((resolve) => setTimeout(resolve, 48));
    const ok = await shareDhikrImage(leaf, copy.adhkar.share);
    setCapturing(false);
    if (!ok) {
      setImageFailed(true);
      setSharing(true);
    }
  };
  const audioState = useDhikrAudio((s) => dockState(s, item.id));

  // Which adhkar are finished, as the header's string of beads shows them. Kept as a short
  // signature so a tap that finishes nothing redraws no bead.
  const doneSignature = items.map((i) => (counterState(stepsFor(i, slot), progress?.[i.id] ?? 0).done ? '1' : '0')).join('');
  const doneFlags = useMemo(() => Array.from(doneSignature, (c) => c === '1'), [doneSignature]);
  const allDone = !doneSignature.includes('0');

  const onTap = useCallback(() => {
    if (Date.now() < guardUntil.current) return;
    const steps = stepsFor(item, slot);
    const taps = useAdhkar.getState().progress[key]?.[item.id] ?? 0;
    const before = counterState(steps, taps);
    if (before.done) return;
    setUndo(null);
    useAdhkar.getState().tap(key, item.id);
    const after = counterState(steps, taps + 1);
    void haptics.select();
    if (after.done) {
      void haptics.success();
      AccessibilityInfo.announceForAccessibility?.(copy.adhkar.counterDone);
      if (turn.current) return;
      // The last dhikr still to be done, whichever page it is on, ends the chapter: its closing leaf.
      const progressNow = useAdhkar.getState().progress[key] ?? {};
      const finished = items.every((i) => counterState(stepsFor(i, slot), progressNow[i.id] ?? 0).done);
      if (index >= last && !finished) return;
      const from = index;
      const to = finished ? closingAt : from + 1;
      const turnOn = () => {
        turn.current = null;
        guardUntil.current = Date.now() + TAP_GUARD_MS;
        move((cur) => (cur === from ? to : cur));
      };
      const voice = useDhikrAudio.getState();
      // Reading the chapter through, the voice turns the pages (and has none to turn after the last).
      if (voice.all && index < last) return;
      // Its recording still sounding, the page waits for it to end rather than cutting it off.
      if (voice.current === item.id) {
        const unsubscribe = useDhikrAudio.subscribe((s) => {
          if (s.current === item.id) return;
          unsubscribe();
          turnOn();
        });
        turn.current = unsubscribe;
        return;
      }
      if (reduceMotion) {
        guardUntil.current = Date.now() + TAP_GUARD_MS;
        move(to);
        return;
      }
      const timer = setTimeout(turnOn, ADVANCE_MS);
      turn.current = () => clearTimeout(timer);
    } else if (after.step !== before.step) {
      void haptics.tick();
      AccessibilityInfo.announceForAccessibility?.(copy.adhkar.step(after.step, after.steps));
    } else if (atMilestone(after)) {
      // A long count (66 and up) is told in thirty-threes, a firmer tick at each.
      void haptics.tick();
      AccessibilityInfo.announceForAccessibility?.(copy.adhkar.tally(after.inStep, after.stepTarget));
    }
  }, [item, items, slot, key, index, last, closingAt, reduceMotion, move]);

  // One count back, for a tap that came one too many: also on a dhikr already done.
  const onUntap = useCallback(() => {
    const steps = stepsFor(item, slot);
    const taps = useAdhkar.getState().progress[key]?.[item.id] ?? 0;
    if (taps <= 0) return;
    cancelTurn();
    setUndo(null);
    useAdhkar.getState().untap(key, item.id);
    void haptics.select();
    AccessibilityInfo.announceForAccessibility?.(counterLabel(steps, taps - 1));
  }, [item, slot, key, cancelTurn]);

  // "Start again" acts at once; what it cleared is kept for the undo bar.
  const reset = () => {
    void haptics.select();
    cancelTurn();
    const before = useAdhkar.getState().progress[key];
    const started = before && Object.values(before).some((n) => n > 0);
    resetChapter(key);
    arrived.current = false;
    guardUntil.current = 0;
    move(0);
    setUndo(started ? { snapshot: { ...before }, index } : null);
  };
  const undoReset = () => {
    if (!undo) return;
    void haptics.select();
    cancelTurn();
    restoreChapter(key, undo.snapshot);
    guardUntil.current = 0;
    move(undo.index);
    setUndo(null);
  };

  // A swipe turns the page as the buttons do, to a page that exists.
  const swipe = useCallback(
    (to: SwipeTurn) => {
      void haptics.select();
      if (to === 'previous') go(index - 1);
      else go(index < last ? index + 1 : closingAt);
    },
    [go, index, last, closingAt],
  );

  // The portal leads to the book's chapters: back to the book when it lies beneath, else in this page's place.
  const toToday = () => {
    void haptics.select();
    router.dismissTo('/(tabs)/today');
  };
  const toChapters = () => {
    void haptics.select();
    router.dismissTo('/adhkar');
  };

  // The choice is the address: the slot goes into the URL, and the page opens again on that half.
  const choose = useCallback(
    (next: ChapterHalf) => {
      if (next === halfOf(slot)) return;
      router.setParams({ slot: next });
    },
    [slot],
  );

  const closingTitle = closingHeading(chapter.id, slot, ar ? chapter.titleAr : chapterTitleEn(chapter));
  // The closing leaf is met once as it arrives: a success haptic and its title read out. Going back
  // to it later, or starting the chapter again, is quiet until the chapter is finished anew.
  const arrived = useRef(false);
  useEffect(() => {
    if (!closing) return;
    if (arrived.current) return;
    arrived.current = true;
    void haptics.success();
    AccessibilityInfo.announceForAccessibility?.(closingTitle.title);
  }, [closing, closingTitle.title]);

  const title = ar ? chapter.titleAr : chapterTitleEn(chapter);
  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top, paddingBottom: closing ? insets.bottom : 0, direction: isRtl(code) ? 'rtl' : 'ltr' }]}>
      {/* The book stays mounted under this screen, with light status text for its dark cover. */}
      <ScreenStatusBar style={j.dark ? 'light' : 'dark'} />
      <View style={styles.header}>
        <BackButton />
        <View accessible accessibilityRole="header" style={styles.titles}>
          <Text
            numberOfLines={2}
            accessibilityLanguage={ar ? 'ar' : undefined}
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={ar ? [styles.titleAr, { color: j.ink, fontSize: AR_TITLE, lineHeight: bookTextLine(AR_TITLE) }] : [styles.title, { color: j.ink }]}
          >
            {title}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.ofN, { color: j.muted }]}>
            {copy.adhkar.ofN(Math.min(index + 1, items.length), items.length)}
          </Text>
        </View>
        <View style={styles.actions}>
          <PortalButton label={copy.adhkar.openChapters} onPress={toChapters} />
          <Pressable
            testID="adhkar-text-size"
            accessibilityRole="button"
            accessibilityLabel={copy.adhkar.textSize}
            accessibilityValue={{ text: copy.adhkar.textSizeName(textSize) }}
            onPress={() => {
              void haptics.select();
              setTextSize(nextTextSize(textSize));
            }}
            style={({ pressed }) => [styles.star, { backgroundColor: j.card, borderColor: j.cardBorder }, pressed && styles.pressed]}
          >
            {/* The letters grow with the size chosen, so the control shows where the text stands. */}
            <Text maxFontSizeMultiplier={1} style={[styles.sizeGlyph, { color: j.ink, fontSize: 13 + TEXT_SIZES.indexOf(textSize) * 3 }]}>
              Aa
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={favourite ? copy.adhkar.favouriteRemove : copy.adhkar.favouriteAdd}
            accessibilityState={{ selected: favourite }}
            onPress={() => {
              void haptics.select();
              toggleFavourite(chapter.id);
            }}
            style={({ pressed }) => [styles.star, { backgroundColor: j.card, borderColor: j.cardBorder }, pressed && styles.pressed]}
          >
            {favourite ? <FilledStar color={j.gold} size={20} /> : <Icon name="star" color={j.ink} size={20} />}
          </Pressable>
        </View>
      </View>
      {chooser ? <SlotChooser value={halfOf(slot)} onChange={choose} /> : null}
      {reading ? <KeepAwakeWhileReading /> : null}
      <View style={styles.beads}>
        <PageBeads done={doneFlags} index={Math.min(index, last)} />
      </View>
      {undo ? <UndoBar message={copy.adhkar.startedAgain} actionLabel={copy.adhkar.undo} onUndo={undoReset} onExpire={dismissUndo} /> : null}
      <SwipePages rtl={isRtl(code)} reduceMotion={reduceMotion} canNext={!closing && (index < last || allDone)} canPrevious={index > 0} onTurn={swipe}
        foot={
          closing ? null : (
            <CounterDock
              key={item.id}
              steps={stepsFor(item, slot)}
              taps={progress?.[item.id] ?? 0}
              onTap={onTap}
              onUntap={onUntap}
              onPrevious={index > 0 ? () => go(index - 1) : null}
              onNext={index < last ? () => go(index + 1) : allDone ? () => go(closingAt) : null}
              bottomInset={insets.bottom}
            />
          )
        }
      >
      <PageTurn key={closing ? 'closing' : item.id} travel={reduceMotion ? 0 : at.travel} rtl={isRtl(code)}>
        {closing ? (
          <ClosingLeaf
            title={closingTitle.title}
            eyebrow={closingTitle.eyebrow}
            arabic={ar && closingTitle.eyebrow !== null}
            total={items.length}
            onToday={toToday}
            onBook={toChapters}
            onAgain={() => go(0)}
          />
        ) : (
        <DhikrPage
          item={item}
          slot={slot}
          showTranslit={showTranslit}
          showMeaning={showMeaning}
          textSize={textSize}
          leafRef={leaf}
          capturing={capturing}
          dock={
            <AudioDock
              state={audioState}
              hasTrack={track !== null}
              canPlayAll={tracks.length > 1}
              reading={reading}
              onListen={() => {
                void haptics.select();
                if (track) useDhikrAudio.getState().toggle(track);
              }}
              onPlayAll={() => {
                void haptics.select();
                // From the page shown to the end of the chapter.
                const from = tracks.findIndex((t) => items.findIndex((i) => i.id === t.id) >= index);
                useDhikrAudio.getState().playAll(from >= 0 ? tracks.slice(from) : tracks);
              }}
            />
          }
          footer={
            <View style={styles.chips}>
              <Chip
                label={showTranslit ? copy.adhkar.translitHide : copy.adhkar.translitShow}
                selected={showTranslit}
                onPress={() => {
                  void haptics.select();
                  setShowTranslit(!showTranslit);
                }}
              />
              {ar ? (
                <Chip
                  testID="adhkar-meaning-toggle"
                  label={showMeaning ? copy.adhkar.meaningHide : copy.adhkar.meaningShow}
                  selected={showMeaning}
                  onPress={() => {
                    void haptics.select();
                    setShowMeaning(!showMeaning);
                  }}
                />
              ) : null}
              <Chip
                testID="adhkar-share"
                icon="share"
                label={copy.adhkar.share}
                onPress={() => {
                  void haptics.select();
                  setImageFailed(false);
                  setSharing(true);
                }}
              />
              <Chip label={copy.adhkar.reset} onPress={reset} />
            </View>
          }
        />
        )}
      </PageTurn>
      </SwipePages>
      <ShareSheet visible={sharing} onClose={() => setSharing(false)} onCopy={copyText} onImage={() => void shareImage()} imageFailed={imageFailed} />
    </View>
  );
});

const TURN_MS = 220;
const TURN_SHIFT = 24;

/**
 * A page arriving: it comes in from the side the Learner is travelling towards (the far side for
 * the next dhikr, mirrored in a right-to-left language) while it fades up. Each page is mounted
 * already at its starting place, so nothing flashes before the move. `travel` 0 (the first page,
 * or Reduce Motion) is simply there.
 */
function PageTurn({ travel, rtl, children }: { travel: -1 | 0 | 1; rtl: boolean; children: ReactNode }) {
  const [turn] = useState(() => {
    const enter = new Animated.Value(travel === 0 ? 1 : 0);
    const from = travel * (rtl ? -1 : 1) * TURN_SHIFT;
    return {
      enter,
      moving: travel !== 0,
      style: {
        opacity: enter.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }),
        transform: [{ translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }],
      },
    };
  });
  useEffect(() => {
    if (!turn.moving) return;
    const anim = Animated.timing(turn.enter, { toValue: 1, duration: TURN_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [turn]);
  return <Animated.View testID="adhkar-page-turn" style={[styles.page, turn.style]}>{children}</Animated.View>;
}

function Chip({ label, onPress, selected, icon, testID }: { label: string; onPress: () => void; selected?: boolean; icon?: IconName; testID?: string }) {
  const j = useJariya();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, icon && styles.chipWithIcon, { borderColor: j.cardBorder, backgroundColor: selected ? j.tintFill : 'transparent' }, pressed && styles.pressed]}
    >
      {icon ? <Icon name={icon} color={selected ? j.tintInk : j.soft} size={16} /> : null}
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.chipText, { color: selected ? j.tintInk : j.soft }]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** An id the book does not hold: said quietly, with the way to the book. */
function NotFound() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const rtl = isRtl(useLanguageCode());
  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top, paddingBottom: insets.bottom, direction: rtl ? 'rtl' : 'ltr' }]}>
      <View style={styles.header}>
        <BackButton />
      </View>
      <View style={styles.missing}>
        <EightPointStar size={26} />
        <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.missingText, { color: j.soft }]}>
          {copy.adhkar.notFound}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.adhkar.toBook}
          onPress={() => router.replace('/adhkar')}
          style={({ pressed }) => [styles.toBook, { backgroundColor: j.buttonFill }, pressed && styles.pressed]}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.toBookText, { color: j.buttonInk }]}>
            {copy.adhkar.toBook}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.sm, minHeight: 60 },
  // The titles start beside the way back, leaving the far side to the portal and the star.
  titles: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
  title: { fontFamily: typeTokens.uiMedium, ...text.subhead },
  titleAr: { fontFamily: BOOK_TEXT, writingDirection: 'rtl' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  beads: { paddingHorizontal: space.xl, paddingBottom: space.xs },
  ofN: { fontFamily: typeTokens.ui, ...text.footnote, ...numeric },
  sizeGlyph: { fontFamily: typeTokens.uiMedium, includeFontPadding: false },
  star: { width: 44, height: 44, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  page: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.sm },
  chip: { minHeight: 44, paddingHorizontal: space.lg, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  chipWithIcon: { flexDirection: 'row', gap: space.xs },
  chipText: { fontFamily: typeTokens.uiMedium, fontSize: size.footnote, lineHeight: 18 },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg, paddingHorizontal: space.xxl },
  missingText: { fontFamily: typeTokens.ui, ...text.body, textAlign: 'center' },
  toBook: { minHeight: 48, paddingHorizontal: space.xl, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  toBookText: { fontFamily: typeTokens.uiMedium, ...text.body },
  pressed: { opacity: 0.72 },
});
