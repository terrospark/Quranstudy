import { router } from '../../../navigation/router';
import { Text as RNText } from 'react-native';
import { Background, Button, HStack, Image, RNHostView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityLabel,
  background,
  buttonBorderShape,
  buttonStyle,
  controlSize,
  cornerRadius,
  foregroundStyle,
  frame,
  multilineTextAlignment,
  padding,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { HeroBackdrop } from '../../today/HeroBackdrop';
import { heroColours } from '../../today/heroColours';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { useJariya } from '../../../theme/theme';
import { SwiftButton, SwiftCard, SwiftLoading, SwiftRNHostView, swiftFont } from '../../../ui/swift';
import type { LearnLesson, LearnStage } from '../learnPath';
import { GRAMMAR_ROUTE, LEARN_PATH_ROUTE, lessonRoute, REVIEW_ROUTE, WORDS_ROUTE } from '../LearnPathList';
import { LitMushafPage } from '../LitMushafPage';
import type { LearnPathView } from '../useLearnPath';
import { withSessionLength } from '../../settings/studyPrefs';
import { litText, nextLessonLine, stageLine } from '../learnText';
import { useLayout } from '../../../ui/primitives/useLayout';

const go = (route: string) => {
  void haptics.select();
  router.push(withSessionLength(route) as never);
};

/**
 * SwiftUI twin of LearnPathList, the Learn home: the learner's own page of the mushaf lit by what
 * they have studied, the lesson to do next, practice, and one row into the whole path.
 */
export function LearnPathListSwift({ view, topicCount }: { view: LearnPathView; topicCount: number | null }) {
  const j = useJariya();
  const path = view.path;
  const started = path ? path.stages.some((s) => s.done > 0) : false;
  const grammarSub = topicCount && topicCount > 0 ? copy.learnGrammarTileSub(topicCount) : null;
  const next = path?.stages.flatMap((s) => s.lessons).find((l) => l.isNext) ?? null;
  const done = path ? path.stages.reduce((n, s) => n + s.done, 0) : 0;
  // SwiftScreen's column: the hero's first frame is fitted to it, not guessed.
  const { columnWidth } = useLayout();

  return (
    <VStack alignment="leading" spacing={16}>
      <SwiftRNHostView>
        <LitMushafPage
          path={path}
          progressKnown={view.status === 'ready' && view.progressKnown}
          initialWidth={columnWidth}
        />
      </SwiftRNHostView>

      <PathStatus view={view} />

      {next ? <NextLesson lesson={next} started={started} /> : null}

      {view.dueCount > 0 ? (
        <SwiftCard
          testID="reviews-due"
          label={`${copy.reviewAndStrengthen}, ${copy.dueCount(view.dueCount)}`}
          onPress={() => go(REVIEW_ROUTE)}
        >
          <HStack>
            <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>{copy.reviewAndStrengthen}</Text>
            <Spacer />
            <Text modifiers={[swiftFont('uiSemiBold', 14), foregroundStyle(j.goldText)]}>
              {copy.dueCount(view.dueCount)}
            </Text>
          </HStack>
        </SwiftCard>
      ) : null}

      <HStack spacing={12}>
        <Tile title={copy.learnWordsTile} sub={copy.learnWordsTileSub} route={WORDS_ROUTE} />
        <Tile title={copy.learnGrammarTile} sub={grammarSub} route={GRAMMAR_ROUTE} />
      </HStack>

      {path && path.lessonCount > 0 ? (
        <SwiftCard
          testID="whole-path"
          label={view.progressKnown ? `${litText.wholePath}, ${litText.barLabel(done, path.lessonCount)}` : litText.wholePath}
          onPress={() => {
            void haptics.select();
            router.push(LEARN_PATH_ROUTE as never);
          }}
        >
          <HStack spacing={12}>
            <VStack alignment="leading" spacing={2}>
              <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>{litText.wholePath}</Text>
              {view.progressKnown ? (
                <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>{litText.barLabel(done, path.lessonCount)}</Text>
              ) : null}
            </VStack>
            <Spacer />
            <Image systemName="chevron.forward" size={13} color={j.soft} />
          </HStack>
        </SwiftCard>
      ) : null}
    </VStack>
  );
}

/** The whole course on its own screen: every stage, the next lesson leading its own. */
export function LearnStagesSwift({ view }: { view: LearnPathView }) {
  const j = useJariya();
  const path = view.path;
  const started = path ? path.stages.some((s) => s.done > 0) : false;
  const next = path?.stages.flatMap((s) => s.lessons).find((l) => l.isNext) ?? null;
  return (
    <VStack alignment="leading" spacing={16}>
      {path && path.lessonCount > 0 ? (
        <Text modifiers={[swiftFont('ui', 16), foregroundStyle(j.soft)]}>
          {copy.learnIntro(path.stageCount, path.lessonCount)}
        </Text>
      ) : null}
      <PathStatus view={view} />
      {path?.stages.map((stage) => (
        <Stage key={stage.stage} stage={stage} started={started} progressKnown={view.progressKnown} next={next} />
      ))}
    </VStack>
  );
}

function PathStatus({ view }: { view: LearnPathView }) {
  const j = useJariya();
  if (view.status === 'loading') return <SwiftLoading label={copy.grammarLoading} />;
  if (view.status === 'error') {
    return (
      <SwiftCard>
        <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>{copy.learnNoLessons}</Text>
        <SwiftButton label={copy.retry} variant="tinted" onPress={view.retry} />
      </SwiftCard>
    );
  }
  if (!view.progressKnown) {
    return (
      <SwiftCard>
        <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>{copy.learnProgressError}</Text>
        <SwiftButton label={copy.retry} variant="tinted" onPress={view.retry} />
      </SwiftCard>
    );
  }
  return null;
}

function Tile({ title, sub, route }: { title: string; sub: string | null; route: string }) {
  const j = useJariya();
  return (
    <SwiftCard label={sub ? `${title}, ${sub}` : title} onPress={() => go(route)}>
      <VStack alignment="leading" spacing={2} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
        <Text modifiers={[swiftFont('display', 17), foregroundStyle(j.ink)]}>{title}</Text>
        {sub ? <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>{sub}</Text> : null}
      </VStack>
    </SwiftCard>
  );
}

/** A number in a circle: filled for the stage in progress, plain otherwise. */
function NumberCircle({ n, size, fill, ink, testID }: { n: number; size: number; fill: string; ink: string; testID: string }) {
  return (
    <Text
      testID={testID}
      modifiers={[
        swiftFont('uiSemiBold', size > 36 ? 16 : 14),
        foregroundStyle(ink),
        frame({ width: size, height: size }),
        background(fill),
        cornerRadius(size / 2),
      ]}
    >
      {`${n}`}
    </Text>
  );
}

function Stage({
  stage,
  started,
  progressKnown,
  next,
}: {
  stage: LearnStage;
  started: boolean;
  progressKnown: boolean;
  next: LearnLesson | null;
}) {
  const j = useJariya();
  const c = heroColours(j);
  const complete = stage.total > 0 && stage.done === stage.total;
  const lead = next && stage.lessons.some((l) => l.id === next.id) ? next : null;
  const current = lead !== null;
  const rows = stage.lessons.filter((l) => l.id !== lead?.id);
  return (
    <VStack
      testID={`stage-${stage.stage}`}
      alignment="leading"
      spacing={16}
      modifiers={[
        padding({ top: 18, bottom: 18, leading: 16, trailing: 16 }),
        frame({ maxWidth: Infinity, alignment: 'leading' }),
        background(j.card),
        cornerRadius(28),
      ]}
    >
      <HStack spacing={12}>
        <NumberCircle
          testID="stage-number"
          n={stage.stage}
          size={40}
          fill={current ? c.fill : j.bg}
          ink={current ? c.ink : j.ink}
        />
        <VStack alignment="leading" spacing={2}>
          {stage.title ? (
            <Text modifiers={[swiftFont('display', current ? 20 : 18), foregroundStyle(j.ink), accessibilityAddTraits(['isHeader'])]}>
              {stage.title}
            </Text>
          ) : null}
          <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>{stageLine(stage.stage, stage.coverageLabel)}</Text>
        </VStack>
        <Spacer />
        {progressKnown && stage.total > 0 ? (
          <Text
            modifiers={[
              swiftFont('ui', 13),
              foregroundStyle(complete ? j.accent : j.soft),
              accessibilityLabel(copy.stageProgressBar(stage.done, stage.total)),
            ]}
          >
            {complete ? copy.stageDone : copy.stageProgress(stage.done, stage.total)}
          </Text>
        ) : null}
      </HStack>
      {lead ? <NextLesson lesson={lead} started={started} /> : null}
      {rows.map((lesson) => (
        <LessonRow key={lesson.id} lesson={lesson} />
      ))}
    </VStack>
  );
}

function NextLesson({ lesson, started }: { lesson: LearnLesson; started: boolean }) {
  const j = useJariya();
  const c = heroColours(j);
  return (
    <Background modifiers={[background(c.fill), cornerRadius(22)]}>
      <VStack
        testID="next-lesson"
        alignment="leading"
        spacing={10}
        modifiers={[padding({ top: 16, bottom: 16, leading: 16, trailing: 16 }), frame({ maxWidth: Infinity, alignment: 'leading' })]}
      >
      <Text modifiers={[swiftFont('ui', 13), foregroundStyle(c.ink)]}>{nextLessonLine(started ? copy.lessonNext : copy.startHere, lesson.minutes)}</Text>
      {lesson.arabicTitle ? (
        <RNHostView matchContents={{ vertical: true }}>
          <RNText
            accessibilityLanguage="ar"
            style={{ fontFamily: 'AmiriQuran', fontSize: 26, lineHeight: 54, color: c.ink, writingDirection: 'rtl', textAlign: 'right' }}
          >
            {lesson.arabicTitle}
          </RNText>
        </RNHostView>
      ) : null}
      <Text modifiers={[swiftFont('display', 19), foregroundStyle(c.ink)]}>{lesson.title}</Text>
      {lesson.coverage !== null ? (
        <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(c.ink)]}>{litText.nextGain(lesson.coverage)}</Text>
      ) : null}
      <Button
        onPress={() => go(lessonRoute(lesson.id))}
        modifiers={[
          buttonStyle('borderedProminent'),
          buttonBorderShape('capsule'),
          controlSize('regular'),
          tint(c.buttonFill),
          accessibilityLabel(copy.startLesson),
        ]}
      >
        <HStack testID="swift-button-label" modifiers={[frame({ maxWidth: Infinity, minHeight: 30 })]}>
          <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(c.buttonInk), multilineTextAlignment('center')]}>
            {copy.startLesson}
          </Text>
        </HStack>
      </Button>
      </VStack>
      <Background.Content>
        <RNHostView>
          <HeroBackdrop ink={c.ink} metal={j.gold} />
        </RNHostView>
      </Background.Content>
    </Background>
  );
}

function LessonRow({ lesson }: { lesson: LearnLesson }) {
  const j = useJariya();
  return (
    <SwiftCard
      compact
      tint={j.bg}
      selected={lesson.isNext}
      label={lesson.completed ? `${lesson.title}, ${copy.lessonDone}` : lesson.isNext ? `${lesson.title}, ${copy.lessonNext}` : lesson.title}
      onPress={() => go(lessonRoute(lesson.id))}
    >
      <HStack spacing={12}>
        <NumberCircle
          testID="lesson-number"
          n={lesson.order}
          size={36}
          fill={lesson.isNext ? heroColours(j).fill : j.card}
          ink={lesson.isNext ? heroColours(j).ink : j.soft}
        />
        <Text modifiers={[swiftFont('uiMedium', 15), foregroundStyle(j.ink)]}>{lesson.title}</Text>
        <Spacer />
        {lesson.completed ? (
          <Image systemName="checkmark.circle.fill" size={18} color={j.accent} />
        ) : (
          <Image systemName="chevron.forward" size={13} color={j.soft} />
        )}
      </HStack>
    </SwiftCard>
  );
}
