import { router } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import type { IconName } from '../../ui/icons';
import { SfSymbol } from '../../ui/native/Symbol';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Card } from '../../ui/primitives/Card';
import type { LearnLesson, LearnStage } from './learnPath';
import type { LearnPathView } from './useLearnPath';

export const lessonRoute = (id: string) => `/practice/lesson?id=${id}`;
export const WORDS_ROUTE = '/practice/vocabulary';
export const GRAMMAR_ROUTE = '/practice/grammar';
export const REVIEW_ROUTE = '/practice/length?mode=review';

function open(route: string) {
  void haptics.select();
  router.push(route as never);
}

interface Props {
  view: LearnPathView;
  /** How many grammar topics exist, or null while that is not known. */
  topicCount: number | null;
}

/** The Learn tab: Words and Grammar as two doors, then every stage and lesson as one path. */
export function LearnPathList({ view, topicCount }: Props) {
  const j = useJariya();
  const path = view.path;
  const started = path ? path.stages.some((s) => s.done > 0) : false;
  return (
    <View style={styles.stack}>
      {path && path.lessonCount > 0 ? (
        <Text style={[styles.intro, { color: j.soft }]}>{copy.learnIntro(path.stageCount, path.lessonCount)}</Text>
      ) : null}

      <View style={styles.tiles}>
        <Tile icon="book" title={copy.learnWordsTile} sub={copy.learnWordsTileSub} route={WORDS_ROUTE} />
        <Tile
          icon="list"
          title={copy.learnGrammarTile}
          sub={topicCount && topicCount > 0 ? copy.learnGrammarTileSub(topicCount) : null}
          route={GRAMMAR_ROUTE}
        />
      </View>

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

      {path?.stages.map((stage) => (
        <Stage key={stage.stage} stage={stage} started={started} progressKnown={view.progressKnown} />
      ))}
    </View>
  );
}

function Tile({ icon, title, sub, route }: { icon: IconName; title: string; sub: string | null; route: string }) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={sub ? `${title}, ${sub}` : title}
      onPress={() => open(route)}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      <Card style={styles.tileCard}>
        <SfSymbol name={icon} size={22} color={j.accent} />
        <Text style={[styles.tileTitle, { color: j.ink }]}>{title}</Text>
        {sub ? <Text style={[styles.tileSub, { color: j.soft }]}>{sub}</Text> : null}
      </Card>
    </Pressable>
  );
}

function Stage({ stage, started, progressKnown }: { stage: LearnStage; started: boolean; progressKnown: boolean }) {
  const j = useJariya();
  const complete = stage.total > 0 && stage.done === stage.total;
  return (
    <View style={styles.stage}>
      <View style={styles.stageHead}>
        <View style={styles.stageNames}>
          <Text style={[styles.eyebrow, { color: j.goldText }]}>{copy.stageNumber(stage.stage)}</Text>
          {stage.title ? (
            <Text accessibilityRole="header" style={[styles.stageTitle, { color: j.ink }]}>
              {stage.title}
            </Text>
          ) : null}
          {stage.coverageLabel ? <Text style={[styles.tileSub, { color: j.soft }]}>{stage.coverageLabel}</Text> : null}
        </View>
        {progressKnown ? (
          <Text style={[styles.progress, { color: complete ? j.accent : j.soft }]}>
            {complete ? copy.stageDone : copy.stageProgress(stage.done, stage.total)}
          </Text>
        ) : null}
      </View>
      {stage.lessons.map((lesson) =>
        lesson.isNext ? (
          <NextLesson key={lesson.id} lesson={lesson} started={started} />
        ) : (
          <LessonRow key={lesson.id} lesson={lesson} />
        ),
      )}
    </View>
  );
}

function NextLesson({ lesson, started }: { lesson: LearnLesson; started: boolean }) {
  const j = useJariya();
  return (
    <Card testID="next-lesson" style={[styles.next, { borderColor: j.goldBadge, borderWidth: 1 }]}>
      <Text style={[styles.eyebrow, { color: j.goldText }]}>{started ? copy.lessonNext : copy.startHere}</Text>
      {lesson.arabicTitle ? (
        <Text accessibilityLanguage="ar" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.arabic, { color: j.ink }]}>
          {lesson.arabicTitle}
        </Text>
      ) : null}
      <Text style={[styles.nextTitle, { color: j.ink }]}>{lesson.title}</Text>
      {lesson.minutes ? <Text style={[styles.tileSub, { color: j.soft }]}>{copy.lessonMinutes(lesson.minutes)}</Text> : null}
      <ActionButton label={copy.startLesson} variant="filled" onPress={() => open(lessonRoute(lesson.id))} />
    </Card>
  );
}

function LessonRow({ lesson }: { lesson: LearnLesson }) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={lesson.completed ? `${lesson.title}, ${copy.lessonDone}` : lesson.title}
      onPress={() => open(lessonRoute(lesson.id))}
      style={({ pressed }) => [styles.row, { borderColor: j.outline }, pressed && styles.pressed]}
    >
      <Text style={[styles.order, { color: j.soft }]}>{lesson.order}</Text>
      <Text style={[styles.rowTitle, styles.grow, { color: j.ink }]}>{lesson.title}</Text>
      {lesson.completed ? <SfSymbol name="check" size={18} color={j.accent} /> : <SfSymbol name="chevron" size={14} color={j.soft} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16, paddingTop: 8, paddingHorizontal: 20 },
  intro: { fontFamily: font.reading, fontSize: 16, lineHeight: 23 },
  tiles: { flexDirection: 'row', gap: 12 },
  tile: { flex: 1 },
  tileCard: { padding: 16, gap: 4, minHeight: 96 },
  tileTitle: { fontFamily: font.display, fontSize: 18, lineHeight: 25, marginTop: 4 },
  tileSub: { fontFamily: font.ui, fontSize: 14, lineHeight: 20 },
  review: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 16, minHeight: 56 },
  due: { fontFamily: font.uiSemiBold, fontSize: 14, lineHeight: 20 },
  loading: { paddingVertical: 24 },
  error: { padding: 18, gap: 12 },
  stage: { gap: 8 },
  stageHead: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' },
  stageNames: { flexShrink: 1, gap: 2 },
  eyebrow: { fontFamily: font.uiSemiBold, fontSize: 12.5, lineHeight: 18, letterSpacing: 0.4 },
  stageTitle: { fontFamily: font.display, fontSize: 20, lineHeight: 28 },
  progress: { fontFamily: font.uiSemiBold, fontSize: 14, lineHeight: 20 },
  next: { padding: 18, gap: 8 },
  arabic: { fontFamily: 'AmiriQuran', fontSize: 28, lineHeight: 63, writingDirection: 'rtl', textAlign: 'left' },
  nextTitle: { fontFamily: font.display, fontSize: 19, lineHeight: 27 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  order: { fontFamily: font.uiSemiBold, fontSize: 14, lineHeight: 20, minWidth: 20 },
  rowTitle: { fontFamily: font.ui, fontSize: 16, lineHeight: 23 },
  grow: { flex: 1 },
  pressed: { opacity: 0.78 },
});
