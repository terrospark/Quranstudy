import { router } from 'expo-router';
import { useState } from 'react';
import { Button, Divider, HStack, LazyVStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonBorderShape,
  buttonStyle,
  foregroundStyle,
  lineLimit,
  padding,
} from '@expo/ui/swift-ui/modifiers';
import { useActiveLearnerId, useChapters, useJuzs, useVerses } from '../../api/queries';
import { chapterReads, useReadingStats } from '../../api/reading';
import type { Chapter, Juz } from '../../api/types';
import { useReaderSettings } from '../../features/reader/readerSettings';
import { juzStart } from '../../features/reader/JuzList';
import { openReader } from '../../features/reader/SurahList';
import { useReaderPosition } from '../../state/readerPosition';
import { useJariya } from '../../theme/theme';
import { SwiftCard } from '../../ui/swift/SwiftCard';
import { SwiftNumberMark, SwiftSectionLabel } from '../../ui/swift/SwiftText';
import { ProfileToolbarButton, SwiftError, SwiftIconButton, SwiftLoading, SwiftScreen, swiftFont, tappable } from '../../ui/swift';
import { useFirstFocus } from '../../ui/useFirstFocus';
import { ReadGoToSheet, ReadIndexMenuSheet } from './ReadNative';
import { SurahRowSwift } from './SurahRowSwift';

type Index = 'surah' | 'juz' | 'page';
const LABELS: Record<Index, string> = { surah: 'Surahs', juz: 'Juz', page: 'Pages' };

function positionOf(path: string | null): { chapter: number; verse?: number } | null {
  const match = path?.match(/^\/reader\/(\d+)(?:\?verse=(\d+))?/);
  if (!match) return null;
  const chapter = Number(match[1]);
  const verse = match[2] ? Number(match[2]) : undefined;
  return chapter >= 1 && chapter <= 114 ? { chapter, ...(verse ? { verse } : {}) } : null;
}

function cleanTranslation(text: string): string {
  return text.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').trim();
}

function ContinueSwift({ chapters }: { chapters: Chapter[] | undefined }) {
  const path = useReaderPosition((s) => s.lastReaderPath);
  const position = positionOf(path);
  const chapter = chapters?.find((item) => item.id === position?.chapter);
  const learnerId = useActiveLearnerId();
  const stats = useReadingStats(learnerId);
  const verseNumber = position?.verse ?? stats.data?.chapters.find((row) => row.chapter === position?.chapter)?.lastVerse ?? 1;
  const translationId = useReaderSettings((s) => s.translationId);
  const verses = useVerses(position?.chapter ?? 0, translationId);
  const verse = verses.data?.find((item) => item.verseNumber === verseNumber);
  const j = useJariya();

  if (!position || !chapter) return null;
  const destination = path ?? `/reader/${position.chapter}${position.verse ? `?verse=${position.verse}` : ''}`;
  const translation = verse?.translations[0]?.text;

  return (
    <SwiftCard
      onPress={() => openReader(destination)}
      label={`Continue reading ${chapter.nameSimple}, ${position.chapter}:${verseNumber}`}
      testID="read-continue-card-swift"
    >
      <HStack alignment="center">
        <SwiftSectionLabel>Continue</SwiftSectionLabel>
        <Spacer />
        <Text modifiers={[swiftFont('uiSemiBold', 14), foregroundStyle(j.accent)]}>Resume</Text>
      </HStack>
      <Text modifiers={[swiftFont('uiMedium', 16), foregroundStyle(j.ink)]}>
        {chapter.nameSimple} · {position.chapter}:{verseNumber}
      </Text>
      {translation ? (
        <Text modifiers={[swiftFont('reading', 17), foregroundStyle(j.soft), lineLimit(2)]}>{cleanTranslation(translation)}</Text>
      ) : null}
    </SwiftCard>
  );
}

function JuzRow({ juz }: { juz: Juz }) {
  const j = useJariya();
  const start = juzStart(juz);
  return (
    <VStack spacing={0}>
      <HStack
        spacing={12}
        alignment="center"
        modifiers={[
          padding({ vertical: 12 }),
          ...(start
            ? tappable(`Juz ${juz.number}, starts at ${start.chapter}:${start.verse}`, () => openReader(`/reader/${start.chapter}?verse=${start.verse}`))
            : [accessibilityLabel(`Juz ${juz.number}`)]),
        ]}
      >
        <SwiftNumberMark n={juz.number} />
        <VStack alignment="leading" spacing={3}>
          <Text modifiers={[swiftFont('uiMedium', 16), foregroundStyle(j.ink)]}>{`Juz ${juz.number}`}</Text>
          {start ? <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>{`Starts at ${start.chapter}:${start.verse}`}</Text> : null}
        </VStack>
        <Spacer />
      </HStack>
      <Divider />
    </VStack>
  );
}

function PageRow({ page }: { page: number }) {
  const j = useJariya();
  return (
    <VStack spacing={0}>
      <HStack
        spacing={12}
        alignment="center"
        modifiers={[padding({ vertical: 12 }), ...tappable(`Page ${page}`, () => router.push(`/reader/page/${page}`))]}
      >
        <SwiftNumberMark n={page} />
        <Text modifiers={[swiftFont('uiMedium', 16), foregroundStyle(j.ink)]}>{`Page ${page}`}</Text>
        <Spacer />
      </HStack>
      <Divider />
    </VStack>
  );
}

export function ReadSwift() {
  const [index, setIndex] = useState<Index>('surah');
  const [goToVisible, setGoToVisible] = useState(false);
  const [indexMenuVisible, setIndexMenuVisible] = useState(false);
  const ready = useFirstFocus();
  const activeId = useActiveLearnerId();
  const chapters = useChapters();
  const juzs = useJuzs();
  const stats = useReadingStats(activeId);
  const reads = chapterReads(stats.data);
  const j = useJariya();

  const trailing = (
    <HStack spacing={8} alignment="center">
      <SwiftIconButton systemImage="magnifyingglass" label="Search" onPress={() => router.navigate('/search')} />
      <Button
        onPress={() => setGoToVisible(true)}
        modifiers={[buttonStyle('borderedProminent'), buttonBorderShape('capsule'), accessibilityLabel('Go to')]}
      >
        <Text modifiers={[swiftFont('uiSemiBold', 14)]}>Go to</Text>
      </Button>
      <ProfileToolbarButton />
    </HStack>
  );

  const list = chapters.error ? (
    <SwiftError error={chapters.error} onRetry={() => void chapters.refetch()} />
  ) : !ready || !chapters.data ? (
    <SwiftLoading label="Loading surahs" />
  ) : index === 'surah' ? (
    <LazyVStack alignment="leading" spacing={0}>
      <LazyVStack.ForEach data={chapters.data} keyExtractor={(chapter) => String(chapter.id)}>
        {({ item }) => <SurahRowSwift chapter={item} read={reads.get(item.id)} onOpen={(verse) => openReader(verse ? `/reader/${item.id}?verse=${verse}` : `/reader/${item.id}`)} />}
      </LazyVStack.ForEach>
    </LazyVStack>
  ) : index === 'juz' ? juzs.error ? (
    <SwiftError error={juzs.error} onRetry={() => void juzs.refetch()} />
  ) : !juzs.data ? (
    <SwiftLoading label="Loading juz" />
  ) : (
    <LazyVStack alignment="leading" spacing={0}>
      <LazyVStack.ForEach data={juzs.data} keyExtractor={(item) => String(item.number)}>
        {({ item }) => <JuzRow juz={item} />}
      </LazyVStack.ForEach>
    </LazyVStack>
  ) : (
    <LazyVStack alignment="leading" spacing={0}>
      <LazyVStack.ForEach data={Array.from({ length: 604 }, (_, i) => i + 1)} keyExtractor={(page) => String(page)}>
        {({ item }) => <PageRow page={item} />}
      </LazyVStack.ForEach>
    </LazyVStack>
  );

  return (
    <>
      <SwiftScreen title="Read" trailing={trailing} testID="read-swift">
        <ContinueSwift chapters={chapters.data} />
        <HStack alignment="center" modifiers={[padding({ top: 4, bottom: 2 })]}>
          <Button
            onPress={() => setIndexMenuVisible(true)}
            modifiers={[accessibilityLabel(`${LABELS[index]}, choose index`)]}
          >
            <HStack spacing={5} alignment="center">
              <SwiftSectionLabel>{LABELS[index]}</SwiftSectionLabel>
              <Text modifiers={[swiftFont('uiMedium', 12), foregroundStyle(j.soft)]}>⌄</Text>
            </HStack>
          </Button>
          <Spacer />
        </HStack>
        {list}
      </SwiftScreen>
      <ReadGoToSheet visible={goToVisible} onClose={() => setGoToVisible(false)} chapters={chapters.data} juzs={juzs.data} />
      <ReadIndexMenuSheet visible={indexMenuVisible} onClose={() => setIndexMenuVisible(false)} selected={index} onSelect={setIndex} />
    </>
  );
}
