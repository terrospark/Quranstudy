import { router } from 'expo-router';
import { useState } from 'react';
import { Text as RNText } from 'react-native';
import { Background, Button, Gauge, HStack, Image, RNHostView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  background,
  buttonBorderShape,
  buttonStyle,
  controlSize,
  cornerRadius,
  foregroundStyle,
  frame,
  gaugeStyle,
  multilineTextAlignment,
  padding,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { HeroBackdrop } from '../../today/HeroBackdrop';
import { heroColours } from '../../today/heroColours';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { useJariya } from '../../../theme/theme';
import { SwiftButton, SwiftCard, SwiftLoading, swiftFont, tappable } from '../../../ui/swift';
import type { LearnLesson, LearnStage } from '../learnPath';
import { GRAMMAR_ROUTE, lessonRoute, REVIEW_ROUTE, stageOpensFirst, WORDS_ROUTE } from '../LearnPathList';
import type { LearnPathView } from '../useLearnPath';
import { withSessionLength } from '../../settings/studyPrefs';

const go = (route: string) => {
  void haptics.select();
  router.push(withSessionLength(route) as never);
};

/** SwiftUI twin of LearnPathList: the whole course as one path, with Words and Grammar as two tiles. */
export function LearnPathListSwift({ view, topicCount }: { view: LearnPathView; topicCount: number | null }) {
  const j = useJariya();
  const path = view.path;
  const started = path ? path.stages.some((s) => s.done > 0) : false;
  const grammarSub = topicCount && topicCount > 0 ? copy.learnGrammarTileSub(topicCount) : null;
  const next = path?.stages.flatMap((s) => s.lessons).find((l) => l.isNext) ?? null;

  return (
    <VStack alignment="leading" spacing={16}>
      {/* The lesson to do next leads, above the fold, so starting never needs a scroll. */}
      {next ? <NextLesson lesson={next} started={started} /> : null}
      {path && path.lessonCount > 0 ? (
        <Text modifiers={[swiftFont('ui', 16), foregroundStyle(j.soft)]}>
          {copy.learnIntro(path.stageCount, path.lessonCount)}
        </Text>
      ) : null}

      <HStack spacing={12}>
        <Tile title={copy.learnWordsTile} sub={copy.learnWordsTileSub} symbol="book" route={WORDS_ROUTE} />
        <Tile title={copy.learnGrammarTile} sub={grammarSub} symbol="list.bullet" route={GRAMMAR_ROUTE} />
      </HStack>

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

      {view.status === 'loading' ? <SwiftLoading label={copy.grammarLoading} /> : null}

      {view.status === 'error' ? (
        <SwiftCard>
          <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>{copy.learnNoLessons}</Text>
          <SwiftButton label={copy.retry} variant="tinted" onPress={view.retry} />
        </SwiftCard>
      ) : null}

      {view.status === 'ready' && !view.progressKnown ? (
        <SwiftCard>
          <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>{copy.learnProgressError}</Text>
          <SwiftButton label={copy.retry} variant="tinted" onPress={view.retry} />
        </SwiftCard>
      ) : null}

      {path?.stages.map((stage, index) => (
        <Stage
          key={stage.stage}
          stage={stage}
          started={started}
          progressKnown={view.progressKnown}
          defaultOpen={stageOpensFirst(stage, index, next)}
        />
      ))}
    </VStack>
  );
}

function Tile({ title, sub, symbol, route }: { title: string; sub: string | null; symbol: string; route: string }) {
  const j = useJariya();
  return (
    <SwiftCard label={sub ? `${title}, ${sub}` : title} onPress={() => go(route)}>
      <VStack alignment="leading" spacing={6}>
        <Image systemName={symbol as never} size={20} color={j.accent} />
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
  defaultOpen,
}: {
  stage: LearnStage;
  started: boolean;
  progressKnown: boolean;
  defaultOpen: boolean;
}) {
  const j = useJariya();
  const [open, setOpen] = useState(defaultOpen);
  const c = heroColours(j);
  const complete = stage.total > 0 && stage.done === stage.total;
  const current = stage.lessons.some((l) => l.isNext);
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
      <HStack
        spacing={12}
        modifiers={tappable(`${copy.stageNumber(stage.stage)}, ${stage.title}, ${open ? copy.stageHideLessons : copy.stageShowLessons}`, () => {
          void haptics.select();
          setOpen((o) => !o);
        })}
      >
        <NumberCircle
          testID="stage-number"
          n={stage.stage}
          size={40}
          fill={current ? c.fill : j.bg}
          ink={current ? c.ink : j.soft}
        />
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(j.goldText)]}>{copy.stageNumber(stage.stage)}</Text>
          <Text modifiers={[swiftFont('display', current ? 20 : 18), foregroundStyle(j.ink)]}>{stage.title}</Text>
          {stage.coverageLabel ? (
            <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>{stage.coverageLabel}</Text>
          ) : null}
        </VStack>
        <Spacer />
        {progressKnown ? (
          <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>
            {complete ? copy.stageDone : copy.stageProgress(stage.done, stage.total)}
          </Text>
        ) : null}
        <Image systemName={open ? 'chevron.up' : 'chevron.down'} size={13} color={j.soft} />
      </HStack>
      {progressKnown && stage.total > 0 ? (
        <Gauge
          testID={`stage-bar-${stage.stage}`}
          value={stage.done / stage.total}
          min={0}
          max={1}
          modifiers={[gaugeStyle('linearCapacity'), tint(complete ? j.gold : j.accent), accessibilityLabel(copy.stageProgressBar(stage.done, stage.total))]}
        />
      ) : null}
      {open ? stage.lessons.map((lesson) => <LessonRow key={lesson.id} lesson={lesson} />) : null}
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
        spacing={6}
        modifiers={[padding({ top: 14, bottom: 12, leading: 14, trailing: 14 }), frame({ maxWidth: Infinity, alignment: 'leading' })]}
      >
      <Text modifiers={[swiftFont('ui', 13), foregroundStyle(c.ink)]}>{started ? copy.lessonNext : copy.startHere}</Text>
      {lesson.arabicTitle ? (
        <RNHostView matchContents={{ vertical: true }}>
          <RNText
            accessibilityLanguage="ar"
            style={{ fontFamily: 'AmiriQuran', fontSize: 22, lineHeight: 50, color: c.ink, writingDirection: 'rtl', textAlign: 'right' }}
          >
            {lesson.arabicTitle}
          </RNText>
        </RNHostView>
      ) : null}
      <Text modifiers={[swiftFont('display', 17), foregroundStyle(c.ink)]}>{lesson.title}</Text>
      {lesson.minutes ? (
        <Text modifiers={[swiftFont('ui', 13), foregroundStyle(c.ink)]}>{copy.lessonMinutes(lesson.minutes)}</Text>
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
