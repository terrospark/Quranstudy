import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FlipInYLeft, FlipInYRight, runOnJS } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { Column } from '../../ui/primitives/Column';
import { useAnnounce } from '../../ui/a11y';
import { useReduceMotion } from '../orbits/useSkyMotion';
import { AyahPage } from './AyahPage';
import { CorrectPage } from './CorrectPage';
import { CoverPage, DrillPage, ExamplePage, FinishPage, TeachPage, WordsPage } from './ChapterPages';
import { EndingFall } from './EndingFall';
import { FamilyPage } from './FamilyPage';
import { coverPicture, pictureFor } from './content/pictures';
import { ListenPage } from './Listen';
import { HearPage } from './HearPage';
import { RoundBack, leaveGrammar, openStep } from './grammarNav';
import { LookPage } from './LookPage';
import { MeetPage } from './MeetPage';
import { NoteBody, NoteSheet } from './NoteSheet';
import { NoticePage } from './NoticePage';
import { clampPage, ideaOf, ideaPageOf, layoutOf, lessonPages, pageId, withAgain, type LessonPage } from './pages';
import { PutPage } from './PutPage';
import { QuranWordsPage } from './QuranWordsPage';
import { newVisit } from './shuffle';
import { StoryPage } from './StoryPage';
import { stopSpeaking } from './speak';
import { stepAfter, waypointById, waypointLabel } from './route';
import { useDone, useRoute, useRouteLearnerId } from './routeStore';
import { hueOf, stageColours } from './StarStage';

/** How far a finger must travel sideways for a swipe to turn the page. */
const SWIPE = 60;

const KIND: Record<LessonPage['kind'], () => string> = {
  cover: () => copy.chapterKindCover,
  look: () => copy.chapterKindLook,
  notice: () => copy.chapterKindNotice,
  note: () => copy.chapterKindNote,
  meet: () => copy.chapterKindMeet,
  put: () => copy.chapterKindPut,
  correct: () => copy.chapterKindCorrect,
  teach: () => copy.chapterKindTeach,
  ending: () => copy.chapterKindEnding,
  words: () => copy.chapterKindWords,
  listen: () => copy.chapterKindListen,
  hear: () => copy.chapterKindHear,
  example: () => copy.chapterKindExample,
  family: () => copy.chapterKindFamily,
  drill: () => copy.chapterKindDrill,
  story: () => copy.chapterKindStory,
  quranWords: () => copy.chapterKindQuranWords,
  ayah: () => copy.chapterKindAyah,
  finish: () => copy.chapterKindFinish,
};

/** Pages that carry their own way on once they are answered. */
const OWN_NEXT: ReadonlySet<LessonPage['kind']> = new Set<LessonPage['kind']>(['notice', 'listen', 'hear', 'family', 'meet', 'put', 'correct', 'drill', 'ayah']);

/**
 * One chapter of the Arabic Ladder as a little book (ADR 0020, after ADR 0015): one idea per page,
 * turned by a swipe, the page buttons or the bead string at the top. The lesson is written fresh for
 * Jariya and is not Quran: its Arabic is set in the Arabic UI font, never the Mushaf font, and
 * labelled "not from the Quran". Only the close sounds, the frequent words and the ayah are Quran
 * (ADR 0029): they come from Quran Foundation, are drawn from the Mushaf, and say so. Nothing is
 * graded or sent to Review; marking a chapter done is the Learner's own choice and locks nothing.
 */
export function RouteChapterScreen({ waypointId }: { waypointId: string }) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const learnerId = useRouteLearnerId();
  const done = useDone(learnerId).includes(waypointId);
  const markDone = useRoute((s) => s.markDone);
  const waypoint = waypointById(waypointId);
  // Leaving the lesson stops the voice and lets go of the clips loaded for it.
  useEffect(() => () => stopSpeaking(true), []);
  // A rung left halfway opens where it was left, with the same questions; any other visit deals them afresh.
  const [left] = useState(() => (learnerId ? useRoute.getState().places[learnerId]?.[waypointId] : undefined));
  // A place kept under another page order points at the wrong page, and its answers belong to questions that
  // may since have changed under the same id: open at the cover and ask them all (ADR 0030).
  const layout = layoutOf(waypointId);
  const moved = left !== undefined && (left.layout ?? 1) !== layout;
  const [visit] = useState(() => left?.visit ?? newVisit());
  const [picks, setPicks] = useState<Readonly<Record<string, boolean>>>(moved ? {} : (left?.picks ?? {}));
  const base = useMemo(() => lessonPages(waypointId, visit), [waypointId, visit]);
  const pages = useMemo(() => withAgain(base, Object.keys(picks).filter((id) => !picks[id]), visit), [base, picks, visit]);
  const [at, setAt] = useState(() => clampPage(moved ? 0 : (left?.at ?? 0), Math.max(1, pages.length)));
  const [dir, setDir] = useState(1);
  const [seen, setSeen] = useState<readonly number[]>(() => Array.from({ length: at + 1 }, (_, i) => i));
  const keepPlace = useRoute((s) => s.keepPlace);
  const end = at === pages.length - 1;
  useEffect(() => {
    if (!learnerId || !waypoint) return;
    // In the readers' order the cover keeps the answers too, so turning back to it loses none.
    const nothing = end || (at === 0 && (layout === 1 || Object.keys(picks).length === 0));
    keepPlace(learnerId, waypointId, nothing ? null : layout === 1 ? { visit, at, picks } : { visit, at, picks, layout });
  }, [learnerId, waypoint, waypointId, visit, at, end, picks, layout, keepPlace]);
  /** The note over the page: closed, or open at an idea (null for the top of it). */
  const [note, setNote] = useState<{ focus: number | null } | null>(null);

  useAnnounce(copy.chapterPageOf(at + 1, pages.length));

  if (!waypoint || pages.length === 0) {
    return (
      <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top + 12 }]} testID="route-chapter">
        <Column wide style={styles.content}>
          <RoundBack onPress={leaveGrammar} />
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.soft }]}>
            {copy.grammarTopicMissing}
          </Text>
        </Column>
      </View>
    );
  }

  const go = (to: number) => {
    const next = clampPage(to, pages.length);
    if (next === at) return;
    void haptics.select();
    setDir(next > at ? 1 : -1);
    setAt(next);
    if (!seen.includes(next)) setSeen([...seen, next]);
  };
  const finish = () => {
    if (!learnerId) return;
    markDone(learnerId, waypointId);
    void haptics.success();
    leaveGrammar();
  };
  const following = stepAfter(waypointId);
  const goOn = () => {
    if (!following) return;
    if (learnerId && !done) markDone(learnerId, waypointId);
    void haptics.success();
    openStep(following.id);
  };
  const first = (id: string) => (right: boolean) => setPicks((was) => (id in was ? was : { ...was, [id]: right }));
  const asked = base.flatMap((p) => (p.kind === 'drill' ? [p.drill] : []));
  const toQuestion = (id: string | null) => {
    const to = pages.findIndex((p) => p.kind === 'drill' && !p.again && (id ? p.drill.id === id : !(p.drill.id in picks)));
    if (to >= 0) go(to);
  };
  const swipe = Gesture.Pan()
    .activeOffsetX([-20, 20])
    .failOffsetY([-14, 14])
    .onEnd((e) => {
      if (e.translationX < -SWIPE) runOnJS(go)(at + 1);
      else if (e.translationX > SWIPE) runOnJS(go)(at - 1);
    });

  const page = pages[at];
  const quran = page.kind === 'ayah' || page.kind === 'quranWords' || page.kind === 'hear';
  const readers = layout === 2;
  const canOpenNote = readers && at < pages.findIndex((p) => p.kind === 'note');
  const idea = page.kind !== 'drill' ? null : readers ? ideaOf(waypointId, page.drill.id) : ideaPageOf(pages, waypointId, page.drill.id);
  // Each rung keeps one colour, on its cover and its last page. Quran pages stay plain.
  const hue = hueOf(waypointId);
  const tint = stageColours(j, hue);
  const tinted = page.kind === 'cover' || page.kind === 'finish';
  // These pages have a button of their own to press, so turning the page is the quieter choice.
  const asks = OWN_NEXT.has(page.kind);
  const entering = reduce ? undefined : (dir > 0 ? FlipInYRight : FlipInYLeft).duration(420);

  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top + 8 }]} testID="route-chapter">
      <Column wide style={styles.top}>
        <View style={styles.topRow}>
          <RoundBack onPress={leaveGrammar} />
          <View style={styles.topText}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1} style={[styles.small, { color: j.soft }]}>
              {copy.grammarRouteLesson(waypointLabel(waypoint))}
            </Text>
            <Text maxFontSizeMultiplier={1.4} numberOfLines={2} style={[styles.topTitle, { color: j.ink }]}>
              {waypoint.point}
            </Text>
          </View>
        </View>
        <Beads pages={pages} at={at} seen={seen} onGo={go} />
      </Column>
      <GestureDetector gesture={swipe}>
        <ScrollView style={styles.flex} contentContainerStyle={styles.scroll}>
          <Column wide style={styles.flex}>
            <Animated.View
              key={pageId(page)}
              entering={entering}
              testID={`lesson-page-${pageId(page)}`}
              style={[styles.page, { backgroundColor: tinted ? tint.wash : j.card, borderColor: tinted ? tint.edge : j.cardBorder, shadowColor: j.ink }]}
            >
              <View style={[styles.spine, { backgroundColor: quran ? withAlpha(j.gold, 0.55) : tint.solid }]} />
              {canOpenNote ? (
                <Pressable
                  testID="note-open"
                  accessibilityRole="button"
                  onPress={() => {
                    void haptics.select();
                    setNote({ focus: null });
                  }}
                  hitSlop={6}
                  style={({ pressed }) => [styles.note, { borderColor: withAlpha(j.gold, 0.6), backgroundColor: withAlpha(j.gold, 0.08) }, pressed && styles.pressed]}
                >
                  <Icon name="tafsir" size={16} color={j.goldText} />
                  <Text maxFontSizeMultiplier={1.6} style={[styles.noteText, { color: j.goldText }]}>
                    {copy.noteOpen}
                  </Text>
                </Pressable>
              ) : null}
              {page.kind === 'cover' ? (
                <CoverPage
                  label={waypointLabel(waypoint)}
                  point={waypoint.point}
                  pages={pages.length}
                  picture={coverPicture(waypointId)}
                  hue={hue}
                  hint={readers ? copy.chapterCoverHintLook : undefined}
                />
              ) : null}
              {page.kind === 'look' ? <LookPage words={page.words} n={page.n} of={page.of} waypointId={waypointId} /> : null}
              {page.kind === 'notice' ? <NoticePage notice={page.notice} onNext={() => go(at + 1)} /> : null}
              {page.kind === 'note' ? <NoteBody waypointId={waypointId} /> : null}
              {page.kind === 'teach' ? <TeachPage text={page.text} n={page.n} /> : null}
              {page.kind === 'ending' ? <EndingFall /> : null}
              {page.kind === 'words' ? <WordsPage words={page.words} /> : null}
              {page.kind === 'listen' ? <ListenPage rounds={page.rounds} onNext={() => go(at + 1)} /> : null}
              {page.kind === 'hear' ? <HearPage rounds={page.rounds} onNext={() => go(at + 1)} /> : null}
              {page.kind === 'example' ? (
                <ExamplePage
                  example={page.example}
                  n={page.n}
                  of={pages.filter((p) => p.kind === 'example').length}
                  picture={pictureFor(page.example.ar)}
                  hue={hue}
                />
              ) : null}
              {page.kind === 'family' ? <FamilyPage family={page.family} onNext={() => go(at + 1)} /> : null}
              {page.kind === 'meet' ? <MeetPage meeting={page.meeting} onNext={() => go(at + 1)} /> : null}
              {page.kind === 'put' ? <PutPage task={page.task} seed={visit} onNext={() => go(at + 1)} /> : null}
              {page.kind === 'correct' ? <CorrectPage correction={page.correction} onNext={() => go(at + 1)} /> : null}
              {page.kind === 'drill' ? (
                <DrillPage
                  drill={page.drill}
                  n={page.n}
                  of={page.of}
                  again={page.again}
                  onFirst={page.again ? undefined : first(page.drill.id)}
                  reveal={readers}
                  onIdea={idea === null ? undefined : () => (readers ? setNote({ focus: idea }) : go(idea))}
                  onNext={() => go(at + 1)}
                />
              ) : null}
              {page.kind === 'story' ? <StoryPage waypointId={waypointId} /> : null}
              {page.kind === 'quranWords' ? <QuranWordsPage waypointId={waypointId} /> : null}
              {page.kind === 'ayah' ? <AyahPage ayah={page.ayah} onNext={() => go(at + 1)} /> : null}
              {page.kind === 'finish' ? (
                <FinishPage
                  waypointId={waypointId}
                  done={done}
                  canMark={learnerId !== null}
                  onDone={finish}
                  onBack={leaveGrammar}
                  untried={asked.filter((d) => !(d.id in picks)).length}
                  missed={asked.filter((d) => picks[d.id] === false)}
                  onQuestion={toQuestion}
                  next={following}
                  onNext={goOn}
                />
              ) : null}
            </Animated.View>
            <Text
              testID={quran ? 'chapter-is-quran' : 'chapter-not-quran'}
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              style={[styles.tag, { color: j.soft }]}
            >
              {quran ? copy.rungAyahSource : `${copy.chapterNotQuran}. ${copy.voiceAiNote}`}
            </Text>
          </Column>
        </ScrollView>
      </GestureDetector>
      {note ? <NoteSheet waypointId={waypointId} focus={note.focus} onClose={() => setNote(null)} /> : null}
      <Column wide style={[styles.bottom, { paddingBottom: insets.bottom + 10 }]}>
        <View style={styles.bar}>
          <Pressable
            testID="page-back"
            accessibilityRole="button"
            accessibilityLabel={copy.chapterPageBack}
            accessibilityState={{ disabled: at === 0 }}
            disabled={at === 0}
            onPress={() => go(at - 1)}
            style={({ pressed }) => [styles.round, { borderColor: j.cardBorder, opacity: at === 0 ? 0.35 : 1 }, pressed && styles.pressed]}
          >
            <Text maxFontSizeMultiplier={1.2} style={[styles.arrow, { color: j.ink }]}>
              ‹
            </Text>
          </Pressable>
          <Text
            testID="page-of"
            accessibilityLiveRegion="polite"
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            style={[styles.small, styles.pageOf, { color: j.soft }]}
          >
            {copy.chapterPageOf(at + 1, pages.length)}
          </Text>
          {end ? (
            <View style={styles.round} />
          ) : (
            <Pressable
              testID="page-next"
              accessibilityRole="button"
              accessibilityLabel={copy.chapterPageNext}
              onPress={() => go(at + 1)}
              style={({ pressed }) => [styles.turn, asks ? { borderColor: j.cardBorder } : { backgroundColor: j.buttonFill, borderColor: j.buttonFill }, pressed && styles.pressed]}
            >
              <Text maxFontSizeMultiplier={1.3} style={[styles.turnText, { color: asks ? j.ink : j.buttonInk }]}>
                {copy.chapterPageNext} ›
              </Text>
            </Pressable>
          )}
        </View>
      </Column>
    </View>
  );
}

/**
 * The string of beads at the top: one bead per page, shaped by what the page holds (a diamond for
 * the cover, a dot for an idea, a square for the words, a ring for a question, a star at the end).
 * Pages already opened are filled; the open one is gold and larger. Tap a bead to go to its page.
 * A screen reader meets the string as one control, swiped up or down to turn the page, instead of a
 * stop for every bead.
 */
function Beads({ pages, at, seen, onGo }: { pages: LessonPage[]; at: number; seen: readonly number[]; onGo: (i: number) => void }) {
  const j = useJariya();
  // A long lesson on a narrow phone: smaller beads, so they stay apart.
  const small = pages.length > 24 ? 7 : 10;
  return (
    <View
      testID="beads"
      style={styles.beads}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={copy.chapterPageGo(at + 1, KIND[pages[at].kind]())}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onGo(at + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
    >
      <View style={[styles.thread, { backgroundColor: withAlpha(j.gold, 0.35) }]} />
      {pages.map((p, i) => {
        const on = i === at;
        const filled = on || seen.includes(i);
        const size = on ? (small === 7 ? 13 : 16) : small;
        const colour = on ? j.gold : filled ? withAlpha(j.gold, 0.6) : j.bg;
        const ring = p.kind === 'drill' || p.kind === 'put' || p.kind === 'correct';
        const shape =
          p.kind === 'cover' || p.kind === 'example'
            ? { borderRadius: 2, transform: [{ rotate: '45deg' }] }
            : p.kind === 'words' || p.kind === 'look' || p.kind === 'note' || p.kind === 'family'
              ? { borderRadius: 3 }
              : { borderRadius: size };
        return (
          <Pressable
            key={pageId(p)}
            testID={`bead-${i}`}
            accessible={false}
            importantForAccessibility="no"
            hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
            onPress={() => onGo(i)}
            style={styles.beadSlot}
          >
            {p.kind === 'finish' ? (
              <Text maxFontSizeMultiplier={1} style={{ fontSize: on ? 20 : 15, lineHeight: 22, color: filled ? j.gold : j.soft }}>
                ✦
              </Text>
            ) : (
              <View
                style={[
                  { width: size, height: size, borderWidth: 1.5, borderColor: on || filled ? j.gold : j.soft },
                  shape,
                  { backgroundColor: ring && !on ? j.bg : colour },
                  ring && { borderWidth: 2.5 },
                ]}
              />
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  content: { gap: 16 },
  top: { gap: 6 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  topText: { flex: 1, minWidth: 0 },
  topTitle: { fontFamily: font.display, fontSize: 17, lineHeight: 22 },
  body: { fontFamily: font.ui, fontSize: 16, lineHeight: 23 },
  small: { fontFamily: font.ui, fontSize: 13, lineHeight: 19 },
  // One row, however many pages: the beads share the width, so the thread always runs through them.
  beads: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 6 },
  thread: { position: 'absolute', left: 8, right: 8, height: 1.5, top: '50%' },
  beadSlot: { flex: 1, minWidth: 0, maxWidth: 28, height: 44, alignItems: 'center', justifyContent: 'center' },
  scroll: { paddingVertical: 12, flexGrow: 1 },
  page: {
    borderWidth: 1,
    borderRadius: 26,
    paddingHorizontal: 20,
    paddingVertical: 22,
    paddingLeft: 26,
    minHeight: 360,
    flexGrow: 1,
    overflow: 'hidden',
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  note: { alignSelf: 'flex-end', minHeight: 36, borderRadius: 18, borderWidth: 1, paddingHorizontal: 12, marginBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 6 },
  noteText: { fontFamily: font.uiSemiBold, fontSize: 13, lineHeight: 18 },
  spine: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 6 },
  bottom: { gap: 6, paddingTop: 6 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  round: { width: 52, height: 52, borderRadius: 26, borderWidth: 1.5, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  arrow: { fontFamily: font.uiSemiBold, fontSize: 28, lineHeight: 32 },
  pageOf: { flex: 1, textAlign: 'center' },
  turn: { minHeight: 52, borderRadius: 26, borderWidth: 1.5, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  turnText: { fontFamily: font.uiSemiBold, fontSize: 16, lineHeight: 22 },
  tag: { fontFamily: font.ui, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  pressed: { opacity: 0.85 },
});
