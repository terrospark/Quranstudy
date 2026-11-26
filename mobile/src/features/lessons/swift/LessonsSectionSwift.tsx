import { useState } from 'react';
import { router } from 'expo-router';
import { HStack, Image, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { foregroundStyle, progressViewStyle, tint } from '@expo/ui/swift-ui/modifiers';
import { useJariya } from '../../../theme/theme';
import { SwiftButton, SwiftCard, SwiftLoading, swiftFont, tappable } from '../../../ui/swift';
import { usePracticeLessons } from '../usePracticeLessons';

const INITIAL_SURAHS = 3;

export function LessonsSectionSwift() {
  const j = useJariya();
  const [selectedStage, setSelectedStage] = useState<number | null>(null);
  const v = usePracticeLessons(selectedStage);
  const [expanded, setExpanded] = useState(false);

  if (v.loading) {
    return <SwiftLoading label="Loading lessons" />;
  }
  if (!v.nextLesson) return null;

  const progressVal = v.totalCount > 0 ? Math.min(1, v.completedCount / v.totalCount) : 0;
  const visibleSurahs = expanded ? v.surahComprehension : v.surahComprehension.slice(0, INITIAL_SURAHS);
  const activeStageNum = v.stage?.stage ?? 1;

  return (
    <VStack alignment="leading" spacing={10}>
      {v.stages.length > 1 ? (
        <HStack spacing={8}>
          {v.stages.map((s) => (
            <SwiftButton
              key={s.stage}
              label={`Stage ${s.stage}`}
              variant={s.stage === activeStageNum ? 'filled' : 'outlined'}
              tone="teal"
              fill={false}
              onPress={() => {
                setSelectedStage(s.stage);
                setExpanded(true);
              }}
            />
          ))}
        </HStack>
      ) : null}
      <HStack alignment="center">
        <Text modifiers={[swiftFont('readingBold', 19), foregroundStyle(j.ink)]}>
          {v.stage ? `Stage ${v.stage.stage}: ${v.stage.title}` : 'Quranic Arabic Lessons'}
        </Text>
        <Spacer />
        {v.stage ? (
          <Text modifiers={[swiftFont('uiSemiBold', 12), foregroundStyle(j.accent)]}>{v.stage.coverageLabel}</Text>
        ) : null}
      </HStack>

      <ProgressView value={progressVal} modifiers={[progressViewStyle('linear'), tint(j.accent)]} />

      {visibleSurahs.length > 0 ? (
        <SwiftCard>
          <VStack alignment="leading" spacing={10}>
            <HStack>
              <Text modifiers={[swiftFont('uiSemiBold', 12), foregroundStyle(j.accent)]}>SURAH COMPREHENSION</Text>
              <Spacer />
              <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.soft)]}>Words & roots unlocked</Text>
            </HStack>
            {visibleSurahs.map((s) => (
              <VStack
                key={s.chapter}
                alignment="leading"
                spacing={4}
                modifiers={tappable(s.name, () => router.push(`/reader/${s.chapter}`))}
              >
                <HStack>
                  <Text modifiers={[swiftFont('uiMedium', 14), foregroundStyle(j.ink)]}>{`${s.name} · ${s.arabicName}`}</Text>
                  <Spacer />
                  <Text modifiers={[swiftFont('uiSemiBold', 12), foregroundStyle(j.accent)]}>
                    {`${s.percent}% (${s.knownTokens}/${s.totalTokens})`}
                  </Text>
                </HStack>
                <ProgressView value={Math.min(1, s.percent / 100)} modifiers={[progressViewStyle('linear'), tint(j.accent)]} />
              </VStack>
            ))}
          </VStack>
        </SwiftCard>
      ) : null}

      {expanded ? (
        <SwiftCard>
          <VStack alignment="leading" spacing={10}>
            {v.rows.map((r) => (
              <HStack
                key={r.lesson.id}
                spacing={10}
                alignment="center"
                modifiers={tappable(r.lesson.title, () =>
                  router.push(`/practice/lesson?id=${encodeURIComponent(r.lesson.id)}`),
                )}
              >
                <VStack alignment="leading" spacing={2}>
                  <Text modifiers={[swiftFont('uiMedium', 15), foregroundStyle(r.completed ? j.soft : j.ink)]}>
                    {`${r.lesson.order}. ${r.lesson.title}`}
                  </Text>
                  <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.muted)]}>{r.lesson.subtitle}</Text>
                </VStack>
                <Spacer />
                <Image
                  systemName={r.completed ? 'checkmark.circle.fill' : 'chevron.right'}
                  size={15}
                  color={r.completed || r.isNext ? j.accent : j.muted}
                />
              </HStack>
            ))}
          </VStack>
        </SwiftCard>
      ) : null}

      <SwiftButton
        label={expanded ? 'Show less' : `Show all lessons (${v.completedCount}/${v.totalCount}) & surahs`}
        variant="outlined"
        fill={false}
        onPress={() => setExpanded((prev) => !prev)}
      />
    </VStack>
  );
}
