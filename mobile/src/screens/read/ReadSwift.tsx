import { router } from 'expo-router';
import { useState } from 'react';
import { Divider, HStack, Image, LazyVStack, Picker, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { background, clipShape, font, foregroundStyle, frame, lineLimit, padding, pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';
import { useDailyPortionHistory } from '../../api/family';
import { useVerseByKey } from '../../api/hifz';
import { useActiveLearnerId, useChapters, useJuzs, useDailyPortion } from '../../api/queries';
import { chapterReads, recentReads, useReadingStats } from '../../api/reading';
import type { Chapter, Juz } from '../../api/types';
import { copy } from '../../copy';
import { relativeDay } from '../../features/read/relativeDay';
import { juzStart, surahDescriptor, surahsByStartingJuz } from '../../features/read/readLayout';
import { weekDays } from '../../features/read/weekDays';
import { surahSubtitle } from '../../features/read/surahSubtitle';
import { openReader } from '../../features/reader/SurahList';
import { useReaderPosition } from '../../state/readerPosition';
import { useThemeSettings } from '../../theme/settings';
import { useJariya } from '../../theme/theme';
import { ProfileToolbarButton, SwiftError, SwiftCard, SwiftIconButton, SwiftLoading, SwiftScreen, swiftFont, tappable } from '../../ui/swift';
import { useFirstFocus } from '../../ui/useFirstFocus';
import { ContinueSwift } from './ContinueSwift';
import { StatsStripSwift } from './StatsStripSwift';
import { inMvp } from '../../features/mvp';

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
        modifiers={[padding({ vertical: 4 }), ...tappable(`Juz' ${juz}, ${collapsed ? 'expand' : 'collapse'}`, onToggle)]}
      >
        <Text modifiers={[swiftFont('uiSemiBold', 17), foregroundStyle(j.ink)]}>{`Juz' ${juz}`}</Text>
        <Spacer />
        <Image systemName={collapsed ? 'chevron.right' : 'chevron.down'} size={14} color={j.soft} />
      </HStack>
      {!collapsed ? (
        <SwiftCard testID={`surah-group-${juz}`}>
          <VStack alignment="leading" spacing={0}>
            {chapters.map((chapter, index) => {
              const sub = surahSubtitle(chapter, reads.get(chapter.id));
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
                    <Text
                      testID="surah-number"
                      modifiers={[
                        swiftFont('uiSemiBold', 15),
                        foregroundStyle(j.tintInk),
                        frame({ width: 44, height: 44 }),
                        background(j.tintFill),
                        clipShape('roundedRectangle', 14),
                      ]}
                    >
                      {String(chapter.id)}
                    </Text>
                    <VStack alignment="leading" spacing={3}>
                      <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>{chapter.nameSimple}</Text>
                      <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>{surahDescriptor(chapter)}</Text>
                    </VStack>
                    <Spacer />
                    <Text modifiers={[font({ family: 'AmiriQuran-Regular', size: 22 }), foregroundStyle(j.accent)]}>{chapter.nameArabic}</Text>
                  </HStack>
                  {index < chapters.length - 1 ? <Divider /> : null}
                </VStack>
              );
            })}
          </VStack>
        </SwiftCard>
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
      <SwiftCard testID={`juz-group-${juz.number}`}>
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
      </SwiftCard>
    </VStack>
  );
}

function JuzStartsSwift({ juzs, chapters }: { juzs: Juz[]; chapters: Chapter[] }) {
  return (
    <LazyVStack alignment="leading" spacing={16}>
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
  const showStats = useThemeSettings((t) => t.showStats);
  const dailyPortion = useDailyPortion(activeId);
  const history = useDailyPortionHistory(activeId, 7);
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
      {inMvp('search') ? (
        <SwiftIconButton systemImage="magnifyingglass" label={copy.search} onPress={() => router.navigate('/search')} />
      ) : null}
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

  const belovedIds = [18, 36, 55, 67];
  const beloved = (chapters.data?.length ?? 0) >= 67
    ? belovedIds.map((id) => chapters.data?.find((c) => c.id === id)).filter((c): c is Chapter => Boolean(c))
    : [];

  return (
    <SwiftScreen title={copy.readTitle} trailing={trailing} testID="read-swift">
      <Picker label="Read view" selection={tab} onSelectionChange={(v) => setTab(v as Tab)} modifiers={[pickerStyle('segmented')]}>
        {TABS.map((t) => (
          <Text key={t.value} modifiers={[tag(t.value), swiftFont('uiMedium', 15)]}>
            {t.label}
          </Text>
        ))}
      </Picker>
      {showStats ? (
        <StatsStripSwift
          streak={dailyPortion.data?.streak.current ?? 0}
          week={weekDays(history.data)}
          points={stats.data ? stats.data.points : null}
          seconds={stats.data?.seconds ?? 0}
          ayatRead={stats.data?.ayatRead ?? 0}
        />
      ) : null}
      <ContinueSwift items={recent} onOpen={(item) => openReader(`/reader/${item.chapter.id}?verse=${item.verse}`)} />
      {tab === 'surah' && beloved.length > 0 ? (
        <HStack spacing={8}>
          {beloved.map((c) => (
            <SwiftCard
              key={c.id}
              compact
              onPress={() => openReader(`/reader/${c.id}`)}
              label={`Open ${c.nameSimple}`}
            >
              <Text modifiers={[swiftFont('uiSemiBold', 13)]}>{c.nameSimple}</Text>
            </SwiftCard>
          ))}
        </HStack>
      ) : null}
      {list}
    </SwiftScreen>
  );
}
