import { router } from '../../navigation/router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Divider, Gauge, HStack, Image, LazyVStack, Picker, RNHostView, Spacer, Text, TextField, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  accessibilityHidden, accessibilityLabel, autocorrectionDisabled, background, clipShape, cornerRadius, font, foregroundStyle, frame,
  padding, pickerStyle, strokeBorder, submitLabel, tag, textFieldStyle,
} from '@expo/ui/swift-ui/modifiers';
import { useVerseByKey } from '../../api/hifz';
import { useActiveLearnerId, useChapters, useJuzs } from '../../api/queries';
import { chapterReads, recentReads, useReadingStats } from '../../api/reading';
import type { Chapter, Juz } from '../../api/types';
import { copy } from '../../copy';
import { relativeDay } from '../../features/read/relativeDay';
import { OFTEN_RECITED, juzRows, juzStart, surahDescriptor, surahsByStartingJuz, type JuzRow } from '../../features/read/readLayout';
import { surahSubtitle } from '../../features/read/surahSubtitle';
import { openReader } from '../../features/reader/SurahList';
import { filterSurahs } from '../../features/reader/surahChooser';
import { MushafAyah } from '../../features/teacher/MushafAyah';
import { readText } from './readText';
import { useReaderPosition } from '../../state/readerPosition';
import { useThemeSettings } from '../../theme/settings';
import { useJariya } from '../../theme/theme';
import { ProfileToolbarButton, SwiftCard, SwiftIconButton, SwiftLoading, SwiftScreen, SwiftSectionLabel, ringModifiers, swiftFont, tappable } from '../../ui/swift';
import { useFirstFocus } from '../../ui/useFirstFocus';
import { useGrowingCount, useWhenSeenOrIdle } from '../../ui/useGrowingCount';
import { ContinueSwift } from './ContinueSwift';
import { KhatmahCardSwift } from './KhatmahCardSwift';
import { inMvp } from '../../features/mvp';
import { useStudyPrefs } from '../../features/settings/studyPrefs';
import { fetchedThisRun, useStartupMark } from '../../ui/startupTiming';

type Tab = 'surah' | 'juz';
/** Read when rendered, so the labels follow a language change. */
const tabs = (): readonly { value: Tab; label: string }[] => [
  { value: 'surah', label: copy.readTabSurahs },
  { value: 'juz', label: copy.readTabJuz },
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
  const arabicNames = useStudyPrefs((s) => s.arabicNames);
  const finished = chapters.filter((c) => (reads.get(c.id)?.read ?? 0) >= c.versesCount).length;
  return (
    <VStack alignment="leading" spacing={8}>
      <HStack
        alignment="center"
        modifiers={[padding({ vertical: 4 }), ...tappable(copy.readJuzToggle(juz, !collapsed), onToggle)]}
      >
        <Text modifiers={[swiftFont('uiSemiBold', 17), foregroundStyle(j.ink)]}>{copy.readJuzN(juz)}</Text>
        {finished > 0 ? (
          <Text testID={`juz-progress-${juz}`} modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.goldText), padding({ leading: 8 })]}>
            {copy.readJuzProgress(finished, chapters.length)}
          </Text>
        ) : null}
        <Spacer />
        <Image systemName={collapsed ? 'chevron.forward' : 'chevron.down'} size={14} color={j.soft} />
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
                      ...tappable(copy.readSurahRow(chapter.id, chapter.nameSimple, sub.fraction > 0 ? sub.text : surahDescriptor(chapter), chapter.firstPage), () =>
                        openReader(sub.verse ? `/reader/${chapter.id}?verse=${sub.verse}` : `/reader/${chapter.id}`),
                      ),
                    ]}
                  >
                    <ZStack modifiers={[frame({ width: 44, height: 44 }), background(j.tintFill), clipShape('circle')]}>
                      {sub.fraction > 0 ? (
                        <Gauge
                          testID="surah-progress"
                          value={sub.fraction}
                          min={0}
                          max={1}
                          modifiers={ringModifiers(44, sub.fraction >= 1 ? j.goldText : j.accent, copy.readSurahRow(chapter.id, chapter.nameSimple, sub.text, chapter.firstPage))}
                        />
                      ) : null}
                      <Text testID="surah-number" modifiers={[swiftFont('uiSemiBold', 15), foregroundStyle(j.tintInk)]}>
                        {String(chapter.id)}
                      </Text>
                    </ZStack>
                    <VStack alignment="leading" spacing={3}>
                      <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>{chapter.nameSimple}</Text>
                      <Text modifiers={[swiftFont('ui', 13), foregroundStyle(sub.fraction > 0 ? j.goldText : j.muted)]}>
                        {sub.fraction > 0 ? sub.text : surahDescriptor(chapter)}
                      </Text>
                    </VStack>
                    <Spacer />
                    {arabicNames ? (
                      <Text modifiers={[font({ family: 'AmiriQuran-Regular', size: 22 }), foregroundStyle(j.accent)]}>{chapter.nameArabic}</Text>
                    ) : null}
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
  open = false,
}: {
  chapters: Chapter[];
  juzs: Juz[];
  reads: ReturnType<typeof chapterReads>;
  /** Every group shows while a search narrows the list, so a match is never hidden in a closed juz. */
  open?: boolean;
}) {
  const j = useJariya();
  const [collapsed, setCollapsed] = useState<Set<number>>(() => new Set());
  const groups = useMemo<JuzRow[]>(() => (open ? surahsByStartingJuz(chapters, juzs) : juzRows(chapters, juzs)), [chapters, juzs, open]);
  // 114 rows of native views made in one go kept the tab blank for about a second. The first juz groups
  // (more than a screenful) come at once, the rest a few per frame below them.
  const shown = useGrowingCount(groups.length, 3, 3);
  useStartupMark('Read: surah list built', groups.length > 0 && shown === groups.length);
  return (
    <LazyVStack alignment="leading" spacing={16}>
      {groups.slice(0, shown).map((group) => group.within ? (
        <Text key={group.juz} testID={`juz-note-${group.juz}`} modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>
          {copy.readJuzNoStart(group.juz, group.within.nameSimple)}
        </Text>
      ) : (
        <SurahGroupSwift
          key={group.juz}
          juz={group.juz}
          chapters={group.chapters}
          reads={reads}
          collapsed={!open && collapsed.has(group.juz)}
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
      <Text modifiers={[swiftFont('uiSemiBold', 17), foregroundStyle(j.ink)]}>{copy.readJuzN(juz.number)}</Text>
      <SwiftCard testID={`juz-group-${juz.number}`}>
        <HStack
          spacing={12}
          alignment="center"
          modifiers={[...tappable(copy.readJuzStartsAt(juz.number, chapter.nameSimple, `${chapter.id}:${verse}`), () => openReader(`/reader/${chapter.id}?verse=${verse}`))]}
        >
          <VStack alignment="leading" spacing={3} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
            <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>{copy.readJuzStart(juz.number)}</Text>
            <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.goldText)]}>
              {`${chapter.nameSimple} ${chapter.nameArabic} · ${chapter.id}:${verse}`}
            </Text>
            {preview.data?.textUthmani ? (
              // The host view cuts at its edges, so the padding keeps tall marks whole; the row takes the tap.
              <RNHostView matchContents={{ vertical: true }}>
                <View pointerEvents="none" style={{ paddingVertical: 4 }}>
                  <MushafAyah verse={preview.data} size={18} align="start" oneLine />
                </View>
              </RNHostView>
            ) : null}
          </VStack>
          <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.soft)]}>
            {String(preview.data?.pageNumber || chapter.firstPage)}
          </Text>
        </HStack>
      </SwiftCard>
    </VStack>
  );
}

function JuzStartsSwift({ juzs, chapters }: { juzs: Juz[]; chapters: Chapter[] }) {
  // Each juz start asks for its first verse: a few per frame, like the surah groups.
  const shown = useGrowingCount(juzs.length, 6, 4);
  return (
    <LazyVStack alignment="leading" spacing={16}>
      {juzs
        .slice()
        .sort((a, b) => a.number - b.number)
        .slice(0, shown)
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
  const j = useJariya();
  const [tab, setTab] = useState<Tab>(() => useStudyPrefs.getState().readTab);
  // Tabs mount at launch, after Today is on screen. The list is built when the tab is first opened, or as
  // soon as the app is next idle, so it is already there on the first tap.
  const ready = useWhenSeenOrIdle(useFirstFocus(), 300);
  useStartupMark('Read: list building', ready);
  const activeId = useActiveLearnerId();
  const chapters = useChapters();
  const juzs = useJuzs();
  useStartupMark('Read: surah list ready', !!chapters.data && !!juzs.data);
  useStartupMark('Read: surah list from the server', fetchedThisRun(chapters.dataUpdatedAt));
  const showStats = useThemeSettings((t) => t.showStats);
  const stats = useReadingStats(activeId);
  const lastReaderPath = useReaderPosition((s) => s.lastReaderPath);
  const [query, setQuery] = useState('');
  const finding = tab === 'surah' && query.trim().length > 0;
  const found = finding ? filterSurahs(chapters.data, query, 'all') : chapters.data;

  const reads = useMemo(() => chapterReads(stats.data), [stats.data]);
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

  // The surah and juz lists ship with the app: they are always there, even offline.
  const list = !ready ? (
    <SwiftLoading label={copy.readLoading} />
  ) : tab === 'surah' ? (
    finding && found.length === 0 ? (
      <Text modifiers={[swiftFont('ui', 15), foregroundStyle(j.soft), padding({ vertical: 24 })]}>{readText.readNoSurahMatches}</Text>
    ) : (
      <SurahGroupsSwift chapters={found} juzs={juzs.data} reads={reads} open={finding} />
    )
  ) : (
    <JuzStartsSwift juzs={juzs.data} chapters={chapters.data} />
  );

  const beloved = (chapters.data?.length ?? 0) >= 67
    ? OFTEN_RECITED.map((id) => chapters.data?.find((c) => c.id === id)).filter((c): c is Chapter => Boolean(c))
    : [];

  return (
    <SwiftScreen title={copy.readTitle} trailing={trailing} testID="read-swift">
      <Picker label={copy.readViewLabel} selection={tab} onSelectionChange={(v) => setTab(v as Tab)} modifiers={[pickerStyle('segmented')]}>
        {tabs().map((t) => (
          <Text key={t.value} modifiers={[tag(t.value), swiftFont('uiMedium', 15)]}>
            {t.label}
          </Text>
        ))}
      </Picker>
      <ContinueSwift items={recent} onOpen={(item) => openReader(`/reader/${item.chapter.id}?verse=${item.verse}`)} />
      {showStats && stats.data ? <KhatmahCardSwift stats={stats.data} /> : null}
      {tab === 'surah' ? (
        /* The inline "Find a surah" field from the Surahs board: it narrows the surah list below. */
        <HStack
          spacing={10}
          alignment="center"
          modifiers={[
            padding({ horizontal: 16 }),
            frame({ minHeight: 48 }),
            background(j.card),
            cornerRadius(24),
            strokeBorder({ content: j.cardBorder, style: { lineWidth: 1 }, shape: 'roundedRectangle', cornerRadius: 24 }),
          ]}
        >
          <Image systemName="magnifyingglass" size={17} color={j.soft} modifiers={[accessibilityHidden(true)]} />
          <TextField
            testID="read-find-surah-swift"
            placeholder={readText.readFindSurah}
            onTextChange={setQuery}
            modifiers={[textFieldStyle('plain'), autocorrectionDisabled(), submitLabel('search'), accessibilityLabel(readText.readFindSurah)]}
          />
        </HStack>
      ) : null}
      {tab === 'surah' && !finding && beloved.length > 0 ? <SwiftSectionLabel>{copy.readOftenRecited}</SwiftSectionLabel> : null}
      {tab === 'surah' && !finding && beloved.length > 0 ? (
        <HStack spacing={8}>
          {beloved.map((c) => (
            <SwiftCard
              key={c.id}
              compact
              onPress={() => openReader(`/reader/${c.id}`)}
              label={copy.readOpenSurah(c.nameSimple)}
            >
              <VStack spacing={2}>
                <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(j.ink)]}>{c.nameSimple}</Text>
                <Text modifiers={[font({ size: 14 }), foregroundStyle(j.goldText)]}>{c.nameArabic}</Text>
              </VStack>
            </SwiftCard>
          ))}
        </HStack>
      ) : null}
      {list}
    </SwiftScreen>
  );
}
