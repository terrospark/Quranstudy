import { router } from 'expo-router';
import { Text as RNText } from 'react-native';
import { HStack, Image, RNHostView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { useJariya } from '../../../theme/theme';
import { SwiftButton, SwiftCard, SwiftLoading, swiftFont } from '../../../ui/swift';
import type { LearnLesson, LearnStage } from '../learnPath';
import { GRAMMAR_ROUTE, lessonRoute, REVIEW_ROUTE, WORDS_ROUTE } from '../LearnPathList';
import type { LearnPathView } from '../useLearnPath';

const go = (route: string) => {
  void haptics.select();
  router.push(route as never);
};

/** SwiftUI twin of LearnPathList: the whole course as one path, with Words and Grammar as two tiles. */
export function LearnPathListSwift({ view, topicCount }: { view: LearnPathView; topicCount: number | null }) {
  const j = useJariya();
  const path = view.path;
  const started = path ? path.stages.some((s) => s.done > 0) : false;
  const grammarSub = topicCount && topicCount > 0 ? copy.learnGrammarTileSub(topicCount) : null;

  return (
    <VStack alignment="leading" spacing={16}>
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

      {path?.stages.map((stage) => (
        <Stage key={stage.stage} stage={stage} started={started} progressKnown={view.progressKnown} />
      ))}
    </VStack>
  );
}

function Tile({ title, sub, symbol, route }: { title: string; sub: string | null; symbol: string; route: string }) {
  const j = useJariya();
  return (
    <SwiftCard label={sub ? `${title}, ${sub}` : title} onPress={() => go(route)}>
      <Image systemName={symbol as never} size={20} color={j.accent} />
      <Text modifiers={[swiftFont('uiSemiBold', 17), foregroundStyle(j.ink)]}>{title}</Text>
      {sub ? <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{sub}</Text> : null}
    </SwiftCard>
  );
}

function Stage({ stage, started, progressKnown }: { stage: LearnStage; started: boolean; progressKnown: boolean }) {
  const j = useJariya();
  const complete = stage.total > 0 && stage.done === stage.total;
  return (
    <VStack alignment="leading" spacing={8}>
      <HStack>
        <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(j.goldText)]}>
          {copy.stageNumber(stage.stage)}
        </Text>
        <Spacer />
        {progressKnown ? (
          <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(complete ? j.accent : j.soft)]}>
            {complete ? copy.stageDone : copy.stageProgress(stage.done, stage.total)}
          </Text>
        ) : null}
      </HStack>
      {stage.title ? (
        <Text modifiers={[swiftFont('display', 22), foregroundStyle(j.ink)]}>{stage.title}</Text>
      ) : null}
      {stage.coverageLabel ? (
        <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{stage.coverageLabel}</Text>
      ) : null}
      {stage.lessons.map((lesson) =>
        lesson.isNext ? (
          <NextLesson key={lesson.id} lesson={lesson} started={started} />
        ) : (
          <LessonRow key={lesson.id} lesson={lesson} />
        ),
      )}
    </VStack>
  );
}

function NextLesson({ lesson, started }: { lesson: LearnLesson; started: boolean }) {
  const j = useJariya();
  return (
    <SwiftCard testID="next-lesson" selected>
      <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(j.goldText)]}>
        {started ? copy.lessonNext : copy.startHere}
      </Text>
      {lesson.arabicTitle ? (
        <RNHostView matchContents={{ vertical: true }}>
          {/* Amiri Quran carries tall marks above and below the line: the generous line height keeps them clear. */}
          <RNText
            accessibilityLanguage="ar"
            style={{ fontFamily: 'AmiriQuran', fontSize: 28, lineHeight: 63, writingDirection: 'rtl', color: j.ink }}
          >
            {lesson.arabicTitle}
          </RNText>
        </RNHostView>
      ) : null}
      <Text modifiers={[swiftFont('display', 20), foregroundStyle(j.ink)]}>{lesson.title}</Text>
      {lesson.minutes ? (
        <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{copy.lessonMinutes(lesson.minutes)}</Text>
      ) : null}
      <SwiftButton label={copy.startLesson} variant="filled" onPress={() => go(lessonRoute(lesson.id))} />
    </SwiftCard>
  );
}

function LessonRow({ lesson }: { lesson: LearnLesson }) {
  const j = useJariya();
  return (
    <SwiftCard
      compact
      label={lesson.completed ? `${lesson.title}, ${copy.lessonDone}` : lesson.title}
      onPress={() => go(lessonRoute(lesson.id))}
    >
      <HStack spacing={12}>
        <Text modifiers={[swiftFont('uiSemiBold', 15), foregroundStyle(j.soft)]}>{String(lesson.order)}</Text>
        <Text modifiers={[swiftFont('ui', 16), foregroundStyle(j.ink)]}>{lesson.title}</Text>
        <Spacer />
        <Image
          systemName={lesson.completed ? 'checkmark.circle.fill' : 'chevron.forward'}
          size={lesson.completed ? 18 : 13}
          color={lesson.completed ? j.accent : j.soft}
        />
      </HStack>
    </SwiftCard>
  );
}
