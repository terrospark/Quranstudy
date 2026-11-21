import { router } from 'expo-router';
import { useState } from 'react';
import { Divider, HStack, Image, LazyVStack, Picker, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { foregroundStyle, lineLimit, padding, pickerStyle, progressViewStyle, tag, tint } from '@expo/ui/swift-ui/modifiers';
import { useWirdHistory } from '../../api/family';
import { useVerseByKey } from '../../api/hifz';
import { useActiveLearnerId, useChapters, useJuzs, useWird } from '../../api/queries';
import { chapterReads, recentReads, useReadingStats } from '../../api/reading';
import type { Chapter, Juz } from '../../api/types';
import { copy } from '../../copy';
import { relativeDay } from '../../features/read/relativeDay';
import { juzStart, surahDescriptor, surahsByStartingJuz } from '../../features/read/readLayout';
import { weekDays } from '../../features/read/weekDays';
import { surahSubtitle } from '../../features/read/surahSubtitle';
import { openReader } from '../../features/reader/SurahList';
import { useReaderPosition } from '../../state/readerPosition';
import { useJariya } from '../../theme/theme';
import { ProfileToolbarButton, SwiftError, SwiftGlassCard, SwiftIconButton, SwiftLoading, SwiftScreen, swiftFont, tappable } from '../../ui/swift';
import { useFirstFocus } from '../../ui/useFirstFocus';
import { ContinueSwift } from './ContinueSwift';
import { StatsStripSwift } from './StatsStripSwift';

type Tab = 'surah' | 'juz';
const TABS: readonly { value: Tab; label: string }[] = [
  { value: 'surah', label: 'Surahs' },
  { value: 'juz', label: "Juz'" },
];

function SurahGroupSwift({
  juz,
  chapters,
  reads,
  collapsed,
  onToggle,
}: {
  juz: number;
  chapters: Chapter[];
  reads: ReturnType<typeof chapterReads>;
  collapsed: boolean;
  onToggle: () => void;
}) {
  const j = useJariya();
  return (
    <VStack alignment="leading" spacing={8}>
      <HStack
        alignment="center"
        modifiers={[padding({ vertical: 6 }), ...tappable(`Juz' ${juz}, ${collapsed ? 'expand' : 'collapse'}`, onToggle)]}
      >
        <Text modifiers={[swiftFont('uiSemiBold', 17), foregroundStyle(j.ink)]}>{`Juz' ${juz}`}</Text>
        <Spacer />
        <Image systemName={collapsed ? 'chevron.right' : 'chevron.down'} size={14} color={j.soft} />
      </HStack>
      {!collapsed ? (
        <VStack alignment="leading" spacing={0} testID={`surah-group-${juz}`}>
          {chapters.map((chapter, index) => {
            const sub = surahSubtitle(chapter, reads.get(chapter.id));
            const readCount = reads.get(chapter.id)?.read ?? 0;
            const progress = chapter.versesCount > 0 ? readCount / chapter.versesCount : 0;
            return (
              <VStack key={chapter.id} alignment="leading" spacing={0}>
                <HStack
                  spacing={12}
                  alignment="center"
                  modifiers={[
                    padding({ vertical: 10 }),
                    ...tappable(`${chapter.id}. ${chapter.nameSimple}, ${surahDescriptor(chapter)}, page ${chapter.firstPage}`, () =>
                      openReader(sub.verse ? `/reader/${chapter.id}?verse=${sub.verse}` : `/reader/${chapter.id}`),
                    ),
                  ]}
                >
                  <VStack alignment="leading" spacing={3}>
                    <HStack spacing={8} alignment="center">
                      <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>{`${chapter.id}. ${chapter.nameSimple}`}</Text>
                      <Text modifiers={[swiftFont('display', 18), foregroundStyle(j.ink)]}>{chapter.nameArabic}</Text>
                    </HStack>
                    <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>{surahDescriptor(chapter)}</Text>
                    {progress > 0 ? (
                      <ProgressView value={progress} modifiers={[progressViewStyle('linear'), tint(j.accent), padding({ top: 4, bottom: 2 })]} />
                    ) : null}
                  </VStack>
                  <Spacer />
                  <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.soft)]}>{String(chapter.firstPage)}</Text>
                </HStack>
                {index < chapters.length - 1 ? <Divider /> : null}
              </VStack>
            );
          })}
        </VStack>
      ) : null}
    </VStack>
  );
}

function SurahGroupsSwift({
  chapters,
  juzs,
  reads,
}: {
  chapters: Chapter[];
  juzs: Juz[];
  reads: ReturnType<typeof chapterReads>;
}) {
  const [collapsed, setCollapsed] = useState<Set<number>>(() => new Set());
  const groups = surahsByStartingJuz(chapters, juzs);
  return (
    <LazyVStack alignment="leading" spacing={16}>
      {groups.map((group) => (
        <SurahGroupSwift
          key={group.juz}
          juz={group.juz}
          chapters={group.chapters}
          reads={reads}
          collapsed={collapsed.has(group.juz)}
          onToggle={() =>
            setCollapsed((previous) => {
              const next = new Set(previous);
              if (next.has(group.juz)) next.delete(group.juz);
              else next.add(group.juz);
              return next;
            })
          }
        />
      ))}
    </LazyVStack>
  );
}

function JuzStartSwift({ juz, chapter, verse }: { juz: Juz; chapter: Chapter; verse: number }) {
  const j = useJariya();
  const preview = useVerseByKey(`${chapter.id}:${verse}`);
  return (
    <VStack alignment="leading" spacing={8}>
      <Text modifiers={[swiftFont('uiSemiBold', 17), foregroundStyle(j.ink)]}>{`Juz' ${juz.number}`}</Text>
      <SwiftGlassCard radius={18} testID={`juz-group-${juz.number}`}>
        <HStack
          spacing={12}
          alignment="center"
          modifiers={[...tappable(`Juz' ${juz.number} starts at ${chapter.nameSimple}, ${chapter.id}:${verse}`, () => openReader(`/reader/${chapter.id}?verse=${verse}`))]}
        >
          <VStack alignment="leading" spacing={3}>
            <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>{`Juz' ${juz.number} start`}</Text>
            <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.goldText)]}>
              {`${chapter.nameSimple} ${chapter.nameArabic} · ${chapter.id}:${verse}`}
            </Text>
            {preview.data?.textUthmani ? (
              <Text modifiers={[foregroundStyle(j.ink), lineLimit(1)]}>{preview.data.textUthmani}</Text>
            ) : null}
          </VStack>
          <Spacer />
          <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.soft)]}>
            {String(preview.data?.pageNumber || chapter.firstPage)}
          </Text>
        </HStack>
      </SwiftGlassCard>
    </VStack>
  );
}

function JuzStartsSwift({ juzs, chapters }: { juzs: Juz[]; chapters: Chapter[] }) {
  const j = useJariya();
  return (
    <LazyVStack alignment="leading" spacing={16}>
      <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>
        Hizb-quarter markers aren’t available yet; showing juz starts.
      </Text>
      {juzs
        .slice()
        .sort((a, b) => a.number - b.number)
        .flatMap((juz) => {
          const start = juzStart(juz);
          const chapter = start && chapters.find((item) => item.id === start.chapter);
          return start && chapter ? [<JuzStartSwift key={juz.number} juz={juz} chapter={chapter} verse={start.verse} />] : [];
        })}
    </LazyVStack>
  );
}

/** The Read tab as a SwiftUI screen (spec §6.1 on §4.6): stats, continue cards, the pill and the lists. */
export function ReadSwift() {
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
      <SwiftIconButton systemImage="bookmark" label={copy.savedPlace} disabled={!lastReaderPath} onPress={() => lastReaderPath && openReader(lastReaderPath)} />
      <SwiftIconButton systemImage="magnifyingglass" label={copy.search} onPress={() => router.navigate('/search')} />
      <ProfileToolbarButton />
    </HStack>
  );

  const list = chapters.error ? (
    <SwiftError error={chapters.error} onRetry={() => void chapters.refetch()} />
  ) : !ready || !chapters.data ? (
    <SwiftLoading label="Loading" />
  ) : tab === 'surah' ? (
    juzs.error ? (
      <SwiftError error={juzs.error} onRetry={() => void juzs.refetch()} />
    ) : juzs.data ? (
      <SurahGroupsSwift chapters={chapters.data} juzs={juzs.data} reads={reads} />
    ) : (
      <SwiftLoading label="Loading" />
    )
  ) : juzs.error ? (
    <SwiftError error={juzs.error} onRetry={() => void juzs.refetch()} />
  ) : !juzs.data ? (
    <SwiftLoading label="Loading" />
  ) : (
    <JuzStartsSwift juzs={juzs.data} chapters={chapters.data} />
  );

  return (
    <SwiftScreen title={copy.readTitle} trailing={trailing} testID="read-swift">
      <Picker label="Read view" selection={tab} onSelectionChange={(v) => setTab(v as Tab)} modifiers={[pickerStyle('segmented')]}>
        {TABS.map((t) => (
          <Text key={t.value} modifiers={[tag(t.value), swiftFont('uiMedium', 15)]}>
            {t.label}
          </Text>
        ))}
      </Picker>
      <StatsStripSwift
        streak={wird.data?.streak.current ?? 0}
        week={weekDays(history.data)}
        points={stats.data ? stats.data.points : null}
        seconds={stats.data?.seconds ?? 0}
        ayatRead={stats.data?.ayatRead ?? 0}
      />
      <ContinueSwift items={recent} onOpen={(item) => openReader(`/reader/${item.chapter.id}?verse=${item.verse}`)} />
      {list}
    </SwiftScreen>
  );
}
