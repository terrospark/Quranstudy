import { router } from '../../navigation/router';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { SfSymbol } from '../../ui/native/Symbol';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Card } from '../../ui/primitives/Card';
import { Icon, type IconName } from '../../ui/icons';
import type { LearnLesson, LearnStage } from './learnPath';
import type { LearnPathView } from './useLearnPath';
import { heroColours } from '../today/heroColours';
import { HeroBackdrop } from '../today/HeroBackdrop';
import { withSessionLength } from '../settings/studyPrefs';
import { litText, nextLessonLine, stageLine } from './learnText';
import { LitMushafPage } from './LitMushafPage';

export const lessonRoute = (id: string) => `/practice/lesson?id=${id}`;
export const WORDS_ROUTE = '/practice/vocabulary';
export const GRAMMAR_ROUTE = '/practice/grammar';
export const REVIEW_ROUTE = '/practice/length?mode=review';

function open(route: string) {
  void haptics.select();
  router.push(withSessionLength(route) as never);
}

interface Props {
  view: LearnPathView;
  /** How many grammar chapters exist (the Arabic Ladder), or null while that is not known. */
  topicCount: number | null;
}

export const LEARN_PATH_ROUTE = '/learn-path';

/**
 * The Learn tab: Al-Fātiḥah as printed, lit by what the learner has studied, then the one lesson to
 * do next, the doors to practice, and a way into the whole path. Short enough to read in one look.
 */
export function LearnPathList({ view, topicCount }: Props) {
  const j = useJariya();
  const path = view.path;
  const started = path ? path.stages.some((s) => s.done > 0) : false;
  const next = path?.stages.flatMap((s) => s.lessons).find((l) => l.isNext) ?? null;
  const done = path ? path.stages.reduce((n, s) => n + s.done, 0) : 0;
  return (
    <View style={styles.stack}>
      <LitMushafPage path={path} progressKnown={view.status === 'ready' && view.progressKnown} />

      <PathStatus view={view} />

      {next ? <NextLesson lesson={next} started={started} /> : null}

      {view.dueCount > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${copy.reviewAndStrengthen}, ${copy.dueCount(view.dueCount)}`}
          onPress={() => open(REVIEW_ROUTE)}
          style={({ pressed }) => [pressed && styles.pressed]}
        >
          <Card style={styles.review}>
            <Text style={[styles.rowTitle, { color: j.ink }]}>{copy.reviewAndStrengthen}</Text>
            <Text style={[styles.due, { color: j.accent }]}>{copy.dueCount(view.dueCount)}</Text>
          </Card>
        </Pressable>
      ) : null}

      <View style={styles.tiles}>
        <Tile title={copy.learnWordsTile} sub={copy.learnWordsTileSub} route={WORDS_ROUTE} />
        <Tile
          title={copy.learnGrammarTile}
          sub={topicCount && topicCount > 0 ? copy.learnGrammarTileSub(topicCount) : null}
          route={GRAMMAR_ROUTE}
        />
      </View>

      {path && path.lessonCount > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={view.progressKnown ? `${litText.wholePath}, ${litText.barLabel(done, path.lessonCount)}` : litText.wholePath}
          onPress={() => {
            void haptics.select();
            router.push(LEARN_PATH_ROUTE as never);
          }}
          style={({ pressed }) => [pressed && styles.pressed]}
          testID="whole-path"
        >
          <Card style={styles.review}>
            <View style={styles.grow}>
              <Text style={[styles.tileTitle, { color: j.ink }]}>{litText.wholePath}</Text>
              {view.progressKnown ? (
                <Text style={[styles.tileSub, { color: j.soft }]}>{litText.barLabel(done, path.lessonCount)}</Text>
              ) : null}
            </View>
            <SfSymbol name="chevron" size={14} color={j.soft} />
          </Card>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Review (when something is due) and the doors to word and grammar practice, without the course. */
/** `topicCount` null leaves the Grammar tile out: the Learn tab shows the Arabic Ladder itself. */
export function LearnDoors({ dueCount, topicCount }: { dueCount: number; topicCount: number | null }) {
  return (
    <View style={styles.doors}>
      {dueCount > 0 ? (
        <Door
          testID="door-review"
          icon="star"
          title={copy.reviewAndStrengthen}
          sub={copy.dueCount(dueCount)}
          accent
          route={REVIEW_ROUTE}
        />
      ) : null}
      <Door testID="door-words" icon="sparkle" title={copy.learnWordsTile} sub={copy.learnWordsTileSub} route={WORDS_ROUTE} />
      {topicCount === null ? null : (
        <Door
          testID="door-grammar"
          icon="book"
          title={copy.learnGrammarTile}
          sub={topicCount > 0 ? copy.learnGrammarTileSub(topicCount) : null}
          route={GRAMMAR_ROUTE}
        />
      )}
    </View>
  );
}

/** One door to practice: an icon in a soft disc, its name, and one line under it. Review carries its count in gold. */
function Door({
  testID,
  icon,
  title,
  sub,
  accent = false,
  route,
}: {
  testID: string;
  icon: IconName;
  title: string;
  sub: string | null;
  accent?: boolean;
  route: string;
}) {
  const j = useJariya();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={sub ? `${title}, ${sub}` : title}
      onPress={() => open(route)}
      style={({ pressed }) => [styles.door, pressed && styles.pressed]}
    >
      <Card style={styles.doorCard}>
        <View style={[styles.doorIcon, { backgroundColor: accent ? j.goldFaint : j.tintFill }]}>
          <Icon name={icon} color={accent ? j.goldText : j.tintInk} size={18} />
        </View>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.tileTitle, { color: j.ink }]}>
          {title}
        </Text>
        {sub ? (
          <Text
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[accent ? styles.due : styles.tileSub, { color: accent ? j.goldText : j.soft }]}
          >
            {sub}
          </Text>
        ) : null}
      </Card>
    </Pressable>
  );
}

/** Loading, a curriculum that failed, or progress that failed: the same cards on the tab and the path. */
function PathStatus({ view }: { view: LearnPathView }) {
  const j = useJariya();
  return (
    <>
      {view.status === 'loading' ? (
        <ActivityIndicator accessibilityLabel={copy.grammarLoading} color={j.accent} style={styles.loading} />
      ) : null}

      {view.status === 'error' ? (
        <Card style={styles.error}>
          <Text style={[styles.rowTitle, { color: j.ink }]}>{copy.learnNoLessons}</Text>
          <ActionButton label={copy.retry} variant="tinted" onPress={view.retry} />
        </Card>
      ) : null}

      {view.status === 'ready' && !view.progressKnown ? (
        <Card style={styles.error}>
          <Text style={[styles.rowTitle, { color: j.ink }]}>{copy.learnProgressError}</Text>
          <ActionButton label={copy.retry} variant="tinted" onPress={view.retry} />
        </Card>
      ) : null}
    </>
  );
}

/** The whole path, every stage and lesson in order, the lesson to do next leading its own stage. */
export function LearnStages({ view }: { view: LearnPathView }) {
  const j = useJariya();
  const path = view.path;
  const started = path ? path.stages.some((s) => s.done > 0) : false;
  const next = path?.stages.flatMap((s) => s.lessons).find((l) => l.isNext) ?? null;
  return (
    <View style={styles.stack}>
      {path && path.lessonCount > 0 ? (
        <Text style={[styles.intro, { color: j.soft }]}>{copy.learnIntro(path.stageCount, path.lessonCount)}</Text>
      ) : null}

      <PathStatus view={view} />

      {path?.stages.map((stage) => (
        <Stage key={stage.stage} stage={stage} progressKnown={view.progressKnown} next={next} started={started} />
      ))}
    </View>
  );
}

function Tile({ title, sub, route }: { title: string; sub: string | null; route: string }) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={sub ? `${title}, ${sub}` : title}
      onPress={() => open(route)}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      <Card style={styles.tileCard}>
        <Text style={[styles.tileTitle, { color: j.ink }]}>{title}</Text>
        {sub ? <Text style={[styles.tileSub, { color: j.soft }]}>{sub}</Text> : null}
      </Card>
    </Pressable>
  );
}

/**
 * A stage as the board draws it: one card, a numbered circle (filled for the current stage), the title over
 * "Stage N, coverage", then its lessons. The stage holding the next lesson carries that lesson as its hero card.
 */
function Stage({
  stage,
  progressKnown,
  next,
  started,
}: {
  stage: LearnStage;
  progressKnown: boolean;
  next: LearnLesson | null;
  started: boolean;
}) {
  const j = useJariya();
  const c = heroColours(j);
  const complete = stage.total > 0 && stage.done === stage.total;
  const lead = next && stage.lessons.some((l) => l.id === next.id) ? next : null;
  const current = lead !== null;
  const rows = stage.lessons.filter((l) => l.id !== lead?.id);
  return (
    <Card testID={`stage-${stage.stage}`} style={styles.stage}>
      <View style={styles.stageHead}>
        <View
          testID="stage-number"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            styles.stageNumber,
            current ? { backgroundColor: c.fill } : { backgroundColor: j.card, borderColor: j.outline, borderWidth: 1.5 },
          ]}
        >
          <Text style={[styles.stageNumberText, { color: current ? c.ink : j.ink }]}>{stage.stage}</Text>
        </View>
        <View style={styles.stageNames}>
          {stage.title ? (
            <Text accessibilityRole="header" style={[styles.stageTitle, { color: j.ink, fontSize: current ? 20 : 18 }]}>
              {stage.title}
            </Text>
          ) : null}
          <Text style={[styles.progress, { color: j.soft }]}>{stageLine(stage.stage, stage.coverageLabel)}</Text>
        </View>
        {progressKnown && stage.total > 0 ? (
          <Text
            accessibilityLabel={copy.stageProgressBar(stage.done, stage.total)}
            style={[styles.progress, { color: complete ? j.accent : j.soft }]}
          >
            {complete ? copy.stageDone : copy.stageProgress(stage.done, stage.total)}
          </Text>
        ) : null}
      </View>
      {lead ? <NextLesson lesson={lead} started={started} /> : null}
      {rows.length > 0 ? (
        <View style={styles.lessons}>
          {rows.map((lesson) => (
            <LessonRow key={lesson.id} lesson={lesson} />
          ))}
        </View>
      ) : null}
    </Card>
  );
}

/** The lesson to do next, inside its stage: the hero's filled card over the star lattice, Arabic title, a light pill button. */
function NextLesson({ lesson, started }: { lesson: LearnLesson; started: boolean }) {
  const j = useJariya();
  const c = heroColours(j);
  return (
    <View testID="next-lesson" style={[styles.next, { backgroundColor: c.fill }]}>
      <HeroBackdrop ink={c.ink} metal={j.gold} />
      <Text style={[styles.nextLine, { color: c.ink }]}>{nextLessonLine(started ? copy.lessonNext : copy.startHere, lesson.minutes)}</Text>
      {lesson.arabicTitle ? (
        <Text accessibilityLanguage="ar" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.arabic, { color: c.ink }]}>
          {lesson.arabicTitle}
        </Text>
      ) : null}
      <Text style={[styles.nextTitle, { color: c.ink }]}>{lesson.title}</Text>
      {lesson.coverage !== null ? (
        <Text style={[styles.nextLine, { color: c.ink }]}>{litText.nextGain(lesson.coverage)}</Text>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.startLesson}
        onPress={() => open(lessonRoute(lesson.id))}
        style={({ pressed }) => [styles.nextButton, { backgroundColor: c.buttonFill }, pressed && styles.pressed]}
      >
        <Text style={[styles.nextButtonText, { color: c.buttonInk }]}>{copy.startLesson}</Text>
      </Pressable>
    </View>
  );
}

function LessonRow({ lesson }: { lesson: LearnLesson }) {
  const j = useJariya();
  const c = heroColours(j);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={lesson.completed ? `${lesson.title}, ${copy.lessonDone}` : lesson.isNext ? `${lesson.title}, ${copy.lessonNext}` : lesson.title}
      onPress={() => open(lessonRoute(lesson.id))}
      style={({ pressed }) => [styles.row, { backgroundColor: j.bg }, lesson.isNext && { borderColor: j.gold, borderWidth: 1.5 }, pressed && styles.pressed]}
    >
      <View testID="lesson-number" style={[styles.orderCircle, { backgroundColor: lesson.isNext ? c.fill : j.card }]}>
        <Text style={[styles.order, { color: lesson.isNext ? c.ink : j.soft }]}>{lesson.order}</Text>
      </View>
      <Text style={[styles.rowTitle, styles.grow, { color: j.ink }]}>{lesson.title}</Text>
      {lesson.completed ? <SfSymbol name="check" size={18} color={j.accent} /> : <SfSymbol name="chevron" size={14} color={j.soft} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16, paddingTop: 8, paddingHorizontal: 20 },
  doors: { flexDirection: 'row', gap: 10, paddingHorizontal: 20 },
  door: { flex: 1 },
  doorCard: { flex: 1, borderRadius: 24, padding: 16, gap: 4 },
  doorIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  intro: { fontFamily: font.ui, fontSize: 15, lineHeight: 22 },
  tiles: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1 },
  tileCard: { borderRadius: 24, paddingVertical: 14, paddingHorizontal: 16, gap: 2 },
  tileTitle: { fontFamily: font.display, fontSize: 17, lineHeight: 23 },
  tileSub: { fontFamily: font.ui, fontSize: 13, lineHeight: 18 },
  review: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 16, minHeight: 56 },
  due: { fontFamily: font.uiSemiBold, fontSize: 14, lineHeight: 20 },
  loading: { paddingVertical: 24 },
  error: { padding: 18, gap: 12 },
  stage: { borderRadius: 28, paddingVertical: 18, paddingHorizontal: 16, gap: 16 },
  stageHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stageNumber: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  stageNumberText: { fontFamily: font.uiSemiBold, fontSize: 16, lineHeight: 20 },
  stageNames: { flex: 1, gap: 2 },
  stageTitle: { fontFamily: font.display, lineHeight: 26 },
  progress: { fontFamily: font.ui, fontSize: 13, lineHeight: 18 },
  lessons: { gap: 6 },
  next: { borderRadius: 22, padding: 16, gap: 10, overflow: 'hidden' },
  nextLine: { fontFamily: font.ui, fontSize: 13, lineHeight: 18 },
  arabic: { fontFamily: 'AmiriQuran', fontSize: 26, lineHeight: 54, writingDirection: 'rtl', textAlign: 'left' },
  nextTitle: { fontFamily: font.display, fontSize: 19, lineHeight: 24 },
  nextButton: { alignSelf: 'flex-start', marginTop: 4, minHeight: 44, paddingHorizontal: 20, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  nextButtonText: { fontFamily: font.uiSemiBold, fontSize: 15, lineHeight: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 6, paddingStart: 6, paddingEnd: 12, borderRadius: 18 },
  orderCircle: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  order: { fontFamily: font.uiSemiBold, fontSize: 14, lineHeight: 18 },
  rowTitle: { fontFamily: font.ui, fontSize: 15, lineHeight: 21 },
  grow: { flex: 1 },
  pressed: { opacity: 0.78 },
});
