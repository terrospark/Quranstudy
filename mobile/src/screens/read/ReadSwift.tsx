import { router } from 'expo-router';
import { useState } from 'react';
import { Button, Divider, HStack, LazyVStack, Picker, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { accessibilityLabel, disabled, foregroundStyle, onTapGesture, padding, pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';
import { useWirdHistory } from '../../api/family';
import { useActiveLearnerId, useChapters, useJuzs, useWird } from '../../api/queries';
import { chapterReads, recentReads, useReadingStats } from '../../api/reading';
import type { Juz } from '../../api/types';
import { copy } from '../../copy';
import { relativeDay } from '../../features/read/relativeDay';
import { weekDays } from '../../features/read/weekDays';
import { openReader } from '../../features/reader/SurahList';
import { useReaderPosition } from '../../state/readerPosition';
import { useJariya } from '../../theme/theme';
import { ProfileToolbarButton, SwiftError, SwiftLoading, SwiftScreen, swiftFont } from '../../ui/swift';
import { useFirstFocus } from '../../ui/useFirstFocus';
import { ContinueSwift, StarBadgeSwift } from './ContinueSwift';
import { StatsStripSwift } from './StatsStripSwift';
import { SurahRowSwift } from './SurahRowSwift';

type Tab = 'surah' | 'juz';
const TABS: readonly { value: Tab; label: string }[] = [
  { value: 'surah', label: 'Surah' },
  { value: 'juz', label: 'Juz' },
];

/** The chapter and ayah a juz starts at, from the first entry of its verse mapping. */
function juzStart(juz: Juz): { chapter: number; verse: number } | null {
  const first = Object.entries(juz.verseMapping)
    .map(([c, range]) => ({ chapter: Number(c), verse: Number(range.split('-')[0]) }))
    .sort((a, b) => a.chapter - b.chapter)[0];
  return first && Number.isFinite(first.verse) ? first : null;
}

function JuzRowSwift({ juz }: { juz: Juz }) {
  const j = useJariya();
  const s = juzStart(juz);
  return (
    <HStack
      spacing={12}
      alignment="center"
      modifiers={[
        padding({ vertical: 10 }),
        ...(s ? [onTapGesture(() => openReader(`/reader/${s.chapter}?verse=${s.verse}`))] : []),
        accessibilityLabel(`Juz ${juz.number}${s ? `, starts at ${s.chapter}:${s.verse}` : ''}`),
      ]}
    >
      <StarBadgeSwift n={juz.number} size={40} />
      <VStack alignment="leading" spacing={2}>
        <Text modifiers={[swiftFont('uiSemiBold', 17), foregroundStyle(j.ink)]}>{`Juz ${juz.number}`}</Text>
        {s ? <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.goldText)]}>{`Starts at ${s.chapter}:${s.verse}`}</Text> : null}
      </VStack>
      <Spacer />
    </HStack>
  );
}

/** The Read tab as a SwiftUI screen (spec §6.1 on §4.6): stats, continue cards, the pill and the lists. */
export function ReadSwift() {
  const j = useJariya();
  const [tab, setTab] = useState<Tab>('surah');
  const ready = useFirstFocus();
  const activeId = useActiveLearnerId();
  const chapters = useChapters();
  const juzs = useJuzs();
  const wird = useWird(activeId);
  const history = useWirdHistory(activeId, 7);
  const stats = useReadingStats(activeId);
  const lastReaderPath = useReaderPosition((s) => s.lastReaderPath);

  const reads = chapterReads(stats.data);
  const recent = recentReads(stats.data)
    .map((r) => {
      const chapter = chapters.data?.find((c) => c.id === r.chapter);
      return chapter ? { chapter, verse: Math.min(r.lastVerse + 1, chapter.versesCount), when: relativeDay(r.lastDate) } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const trailing = (
    <HStack spacing={4}>
      <Button
        systemImage="bookmark"
        onPress={() => lastReaderPath && openReader(lastReaderPath)}
        modifiers={[accessibilityLabel(copy.savedPlace), disabled(!lastReaderPath), foregroundStyle(lastReaderPath ? j.ink : j.muted)]}
      />
      <Button systemImage="magnifyingglass" onPress={() => router.navigate('/search')} modifiers={[accessibilityLabel(copy.search), foregroundStyle(j.ink)]} />
      <ProfileToolbarButton />
    </HStack>
  );

  const list = chapters.error ? (
    <SwiftError error={chapters.error} onRetry={() => void chapters.refetch()} />
  ) : !ready || !chapters.data ? (
    <SwiftLoading label="Loading" />
  ) : tab === 'surah' ? (
    <LazyVStack alignment="leading" spacing={0}>
      <LazyVStack.ForEach data={chapters.data} keyExtractor={(c) => String(c.id)}>
        {({ item }) => (
          <VStack alignment="leading" spacing={0}>
            <SurahRowSwift chapter={item} read={reads.get(item.id)} onOpen={(verse) => openReader(verse ? `/reader/${item.id}?verse=${verse}` : `/reader/${item.id}`)} />
            <Divider />
          </VStack>
        )}
      </LazyVStack.ForEach>
    </LazyVStack>
  ) : juzs.error ? (
    <SwiftError error={juzs.error} onRetry={() => void juzs.refetch()} />
  ) : !juzs.data ? (
    <SwiftLoading label="Loading" />
  ) : (
    <LazyVStack alignment="leading" spacing={0}>
      <LazyVStack.ForEach data={juzs.data} keyExtractor={(z) => String(z.number)}>
        {({ item }) => (
          <VStack alignment="leading" spacing={0}>
            <JuzRowSwift juz={item} />
            <Divider />
          </VStack>
        )}
      </LazyVStack.ForEach>
    </LazyVStack>
  );

  return (
    <SwiftScreen title={copy.readTitle} trailing={trailing} testID="read-swift">
      <StatsStripSwift
        streak={wird.data?.streak.current ?? 0}
        week={weekDays(history.data)}
        points={stats.data ? stats.data.points : null}
        seconds={stats.data?.seconds ?? 0}
        ayatRead={stats.data?.ayatRead ?? 0}
      />
      <ContinueSwift items={recent} onOpen={(item) => openReader(`/reader/${item.chapter.id}?verse=${item.verse}`)} />
      <Picker label="Surah or Juz" selection={tab} onSelectionChange={(v) => setTab(v as Tab)} modifiers={[pickerStyle('segmented')]}>
        {TABS.map((t) => (
          <Text key={t.value} modifiers={[tag(t.value), swiftFont('uiMedium', 15)]}>
            {t.label}
          </Text>
        ))}
      </Picker>
      {list}
    </SwiftScreen>
  );
}
