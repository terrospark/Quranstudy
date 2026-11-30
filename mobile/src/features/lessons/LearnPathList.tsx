import { useState } from 'react';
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
import { heroColours } from '../today/heroColours';
import { HeroBackdrop } from '../today/HeroBackdrop';
import { withSessionLength } from '../settings/studyPrefs';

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
  /** How many grammar topics exist, or null while that is not known. */
  topicCount: number | null;
}

/**
 * The Learn tab: the lesson to do next leads (above the fold, so starting never needs a scroll),
 * then Words and Grammar as two doors, then every stage and lesson as one path.
 */
export function LearnPathList({ view, topicCount }: Props) {
  const j = useJariya();
  const path = view.path;
  const started = path ? path.stages.some((s) => s.done > 0) : false;
  const next = path?.stages.flatMap((s) => s.lessons).find((l) => l.isNext) ?? null;
  return (
    <View style={styles.stack}>
      {next ? <NextLesson lesson={next} started={started} /> : null}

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

      {path && path.lessonCount > 0 ? (
        <Text style={[styles.intro, { color: j.soft }]}>{copy.learnIntro(path.stageCount, path.lessonCount)}</Text>
      ) : null}

      {path?.stages.map((stage, i) => (
        <Stage key={stage.stage} stage={stage} progressKnown={view.progressKnown} defaultOpen={stageOpensFirst(stage, i, next)} />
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

/** A stage as the prototype draws it: one card, a numbered circle (filled for the current stage), then its lessons. */
function Stage({ stage, progressKnown, defaultOpen }: { stage: LearnStage; progressKnown: boolean; defaultOpen: boolean }) {
  const j = useJariya();
  const c = heroColours(j);
  const complete = stage.total > 0 && stage.done === stage.total;
  const current = stage.lessons.some((l) => l.isNext);
  const [open, setOpen] = useState(defaultOpen);
  const share = stage.total > 0 ? stage.done / stage.total : 0;
  return (
    <Card testID={`stage-${stage.stage}`} style={styles.stage}>
      <Pressable
        testID={`stage-toggle-${stage.stage}`}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${copy.stageNumber(stage.stage)}, ${stage.title ?? ''}, ${open ? copy.stageHideLessons : copy.stageShowLessons}`}
        onPress={() => {
          void haptics.select();
          setOpen((o) => !o);
        }}
        style={styles.stageHead}
      >
        <View
          testID="stage-number"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            styles.stageNumber,
            current ? { backgroundColor: c.fill } : { backgroundColor: j.card, borderColor: j.outline, borderWidth: 1.5 },
          ]}
        >
          <Text style={[styles.stageNumberText, { color: current ? c.ink : j.soft }]}>{stage.stage}</Text>
        </View>
        <View style={styles.stageNames}>
          <Text style={[styles.eyebrow, { color: j.goldText }]}>{copy.stageNumber(stage.stage)}</Text>
          {stage.title ? (
            <Text accessibilityRole="header" style={[styles.stageTitle, { color: j.ink, fontSize: current ? 20 : 18 }]}>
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
        <Text style={[styles.stageChevron, { color: j.soft }]}>{open ? '⌄' : '›'}</Text>
      </Pressable>
      {progressKnown && stage.total > 0 ? (
        <View
          testID={`stage-bar-${stage.stage}`}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={copy.stageProgressBar(stage.done, stage.total)}
          accessibilityValue={{ min: 0, max: stage.total, now: stage.done }}
          style={[styles.stageBar, { backgroundColor: j.track }]}
        >
          <View style={[styles.stageBarFill, { width: `${Math.round(share * 100)}%`, backgroundColor: complete ? j.gold : j.accent }]} />
        </View>
      ) : null}
      {open && stage.lessons.length > 0 ? (
        <View style={styles.lessons}>
          {stage.lessons.map((lesson) => (
            <LessonRow key={lesson.id} lesson={lesson} />
          ))}
        </View>
      ) : null}
    </Card>
  );
}

/** The lesson to do next, at the top: the hero's filled card over the star lattice, Arabic title, a light pill button. */
function NextLesson({ lesson, started }: { lesson: LearnLesson; started: boolean }) {
  const j = useJariya();
  const c = heroColours(j);
  return (
    <View testID="next-lesson" style={[styles.next, { backgroundColor: c.fill }]}>
      <HeroBackdrop ink={c.ink} metal={j.gold} />
      <Text style={[styles.nextLine, { color: c.ink }]}>{started ? copy.lessonNext : copy.startHere}</Text>
      {lesson.arabicTitle ? (
        <Text accessibilityLanguage="ar" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.arabic, { color: c.ink }]}>
          {lesson.arabicTitle}
        </Text>
      ) : null}
      <Text style={[styles.nextTitle, { color: c.ink }]}>{lesson.title}</Text>
      {lesson.minutes ? <Text style={[styles.nextLine, { color: c.ink }]}>{copy.lessonMinutes(lesson.minutes)}</Text> : null}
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

/** Only the stage in progress opens at first; with nothing in progress, the first unfinished one does. */
export function stageOpensFirst(stage: LearnStage, index: number, next: LearnLesson | null): boolean {
  if (next) return stage.lessons.some((l) => l.isNext);
  return index === 0;
}

const styles = StyleSheet.create({
  stageChevron: { fontFamily: font.uiSemiBold, fontSize: 18, minWidth: 16, textAlign: 'center' },
  stageBar: { height: 6, borderRadius: 3, overflow: 'hidden' },
  stageBarFill: { height: 6, borderRadius: 3 },
  stack: { gap: 16, paddingTop: 8, paddingHorizontal: 20 },
  intro: { fontFamily: font.ui, fontSize: 15, lineHeight: 22 },
  tiles: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1 },
  tileCard: { paddingVertical: 14, paddingHorizontal: 16, gap: 4 },
  tileTitle: { fontFamily: font.display, fontSize: 17, lineHeight: 23, marginTop: 4 },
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
  eyebrow: { fontFamily: font.uiSemiBold, fontSize: 12.5, lineHeight: 18, letterSpacing: 0.4 },
  stageTitle: { fontFamily: font.display, lineHeight: 26 },
  progress: { fontFamily: font.ui, fontSize: 13, lineHeight: 18 },
  lessons: { gap: 6 },
  next: { borderRadius: 22, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 12, gap: 6, overflow: 'hidden' },
  nextLine: { fontFamily: font.ui, fontSize: 13, lineHeight: 18 },
  arabic: { fontFamily: 'AmiriQuran', fontSize: 22, lineHeight: 50, writingDirection: 'rtl', textAlign: 'left' },
  nextTitle: { fontFamily: font.display, fontSize: 17, lineHeight: 22 },
  nextButton: { alignSelf: 'flex-start', marginTop: 4, minHeight: 44, paddingHorizontal: 20, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  nextButtonText: { fontFamily: font.uiSemiBold, fontSize: 15, lineHeight: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 6, paddingStart: 6, paddingEnd: 12, borderRadius: 18 },
  orderCircle: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  order: { fontFamily: font.uiSemiBold, fontSize: 14, lineHeight: 18 },
  rowTitle: { fontFamily: font.ui, fontSize: 15, lineHeight: 21 },
  grow: { flex: 1 },
  pressed: { opacity: 0.78 },
});
