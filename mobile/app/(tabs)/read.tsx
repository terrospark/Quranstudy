import { useCallback, useMemo, useState } from 'react';
import { router } from '../../src/navigation/router';
import { PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { useActiveLearnerId, useChapters, useJuzs } from '../../src/api/queries';
import { chapterReads, recentReads, useReadingStats } from '../../src/api/reading';
import { useVerseByKey } from '../../src/api/hifz';
import type { Chapter, ChapterRead, Juz } from '../../src/api/types';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { AccessibleTextInput as TextInput } from '../../src/ui/AccessibleTextInput';
import { filterSurahs } from '../../src/features/reader/surahChooser';
import { readText } from '../../src/screens/read/readText';
import { copy } from '../../src/copy';
import { inMvp } from '../../src/features/mvp';
import { SurahMedallion } from '../../src/features/read/SurahMedallion';
import { surahSubtitle } from '../../src/features/read/surahSubtitle';
import { Column } from '../../src/ui/primitives/Column';
import { relativeDay } from '../../src/features/read/relativeDay';
import { OFTEN_RECITED, juzRows, juzStart, surahDescriptor, surahsByStartingJuz, type JuzRow } from '../../src/features/read/readLayout';
import { ContinueNative, type RecentNativeItem } from '../../src/features/read/ReadNativeSections';
import { KhatmahCard } from '../../src/features/read/KhatmahCard';
import { useThemeSettings } from '../../src/theme/settings';
import { useJariya } from '../../src/theme/theme';
import { Glass } from '../../src/ui/Glass';
import { Icon } from '../../src/ui/icons';
import { LargeTitle } from '../../src/ui/LargeTitle';
import { useTabContentInset } from '../../src/ui/NowPlaying';
import { OrnamentDivider } from '../../src/ui/OrnamentDivider';
import { ProfileButton } from '../../src/ui/ProfileButton';
import { useFirstFocus } from '../../src/ui/useFirstFocus';
import { useWhenSeenOrIdle } from '../../src/ui/useGrowingCount';
import { ReadSwift } from '../../src/screens/read/ReadSwift';
import { readerSwiftUI } from '../../src/ui/swift/readerLook';
import { haptics } from '../../src/haptics';
import { useReaderPosition } from '../../src/state/readerPosition';
import { text as textSize } from '../../src/theme/scale';
import { MAX_FONT_SCALE } from '../../src/theme/type';
import { useStudyPrefs } from '../../src/features/settings/studyPrefs';
import { fetchedThisRun, useStartupMark } from '../../src/ui/startupTiming';


/** SwiftUI on iOS (spec §4.6); the React Native screen everywhere else. */
export default function Read() {
  return readerSwiftUI() ? <ReadSwift /> : <ReadNative />;
}

type Tab = 'surah' | 'juz';
/** Read when rendered, so the labels follow a language change. */
const tabs = (): readonly { value: Tab; label: string }[] => [
  { value: 'surah', label: copy.readTabSurahs },
  { value: 'juz', label: copy.readTabJuz },
];
const SWIPE_PX = 50;

function Switcher({ value, onChange }: { value: Tab; onChange: (t: Tab) => void }) {
  const j = useJariya();
  return (
    <Glass strength="bar" radius={22} style={styles.switch}>
      <View accessibilityRole="tablist" style={styles.switchRow}>
        {tabs().map((t) => {
          const selected = t.value === value;
          return (
            <Pressable
              key={t.value}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => onChange(t.value)}
              style={[styles.segment, selected && { backgroundColor: j.buttonFill }]}
            >
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.segmentText, { color: selected ? j.buttonInk : j.ink }]}>
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </Glass>
  );
}

export function ReadNative() {
  const j = useJariya();
  const [tab, setTab] = useState<Tab>(() => useStudyPrefs.getState().readTab);
  const contentInset = useTabContentInset();
  // Built ahead once the app is idle after launch (as ReadSwift does), so the first tap does not wait on 114 rows.
  const ready = useWhenSeenOrIdle(useFirstFocus(), 300);
  const activeId = useActiveLearnerId();
  const chapters = useChapters();
  const juzs = useJuzs();
  useStartupMark('Read: surah list ready', !!chapters.data && !!juzs.data);
  useStartupMark('Read: surah list from the server', fetchedThisRun(chapters.dataUpdatedAt));
  const showStats = useThemeSettings((t) => t.showStats);
  const stats = useReadingStats(activeId);
  const reads = useMemo(() => chapterReads(stats.data), [stats.data]);
  const lastReaderPath = useReaderPosition((s) => s.lastReaderPath);
  const [query, setQuery] = useState('');
  const finding = tab === 'surah' && query.trim().length > 0;
  const found = finding ? filterSurahs(chapters.data, query, 'all') : chapters.data;
  const show = useCallback((next: Tab) => {
    if (next === tab) return;
    void haptics.select();
    setTab(next);
  }, [tab]);

  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 24 && Math.abs(g.dx) > 2 * Math.abs(g.dy),
        onPanResponderRelease: (_, g) => {
          if (g.dx <= -SWIPE_PX) show('juz');
          else if (g.dx >= SWIPE_PX) show('surah');
        },
      }),
    [show],
  );

  const recent = recentReads(stats.data).flatMap((read): RecentNativeItem[] => {
    const chapter = chapters.data?.find((item) => item.id === read.chapter);
    return chapter
      ? [{ chapter, verse: Math.min(read.lastVerse + 1, chapter.versesCount), when: relativeDay(read.lastDate) }]
      : [];
  });
  // The surah and juz lists ship with the app: they are always there, even offline.
  const list = !ready ? (
    <View style={styles.pending} />
  ) : tab === 'surah' ? (
    finding && found.length === 0 ? (
      <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.noMatch, { color: j.soft }]}>
        {readText.readNoSurahMatches}
      </Text>
    ) : (
      <SurahGroups chapters={found} juzs={juzs.data} reads={reads} open={finding} />
    )
  ) : (
    <JuzStarts juzs={juzs.data} chapters={chapters.data} />
  );

  const beloved = (chapters.data?.length ?? 0) >= 67
    ? OFTEN_RECITED.map((id) => chapters.data?.find((c) => c.id === id)).filter((c): c is Chapter => Boolean(c))
    : [];

  return (
    <LargeTitle
      title={copy.readTitle}
      right={
        <View style={styles.headerActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.savedPlace}
            accessibilityState={{ disabled: !lastReaderPath }}
            disabled={!lastReaderPath}
            onPress={() => {
              if (!lastReaderPath) return;
              void haptics.select();
              router.push(lastReaderPath as never);
            }}
            style={{ opacity: lastReaderPath ? 1 : 0.4 }}
          >
            <Glass strength="bar" radius={22} style={styles.bookmarkBtn}>
              <Icon name="bookmark" color={j.ink} size={18} />
            </Glass>
          </Pressable>
          {inMvp('search') ? (
            <Pressable accessibilityRole="button" accessibilityLabel={copy.search} onPress={() => router.navigate('/search')}>
              <Glass strength="bar" radius={22} style={styles.bookmarkBtn}>
                <Icon name="search" color={j.ink} size={18} />
              </Glass>
            </Pressable>
          ) : null}
          <ProfileButton />
        </View>
      }
      bottomInset={contentInset}
      pinned={<Switcher value={tab} onChange={show} />}
    >
      <Column wide>
      <View style={styles.content} {...swipe.panHandlers}>
        <ContinueNative
          items={recent}
          onOpen={(item) => {
            void haptics.select();
            router.push(`/reader/${item.chapter.id}?verse=${item.verse}`);
          }}
        />
        {showStats && stats.data ? <KhatmahCard stats={stats.data} /> : null}
        {tab === 'surah' ? <FindSurah value={query} onChange={setQuery} /> : null}
        {tab === 'surah' && !finding && beloved.length > 0 && (
          <View style={styles.belovedWrap}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.belovedLabel, { color: j.soft }]}>
              {copy.readOftenRecited}
            </Text>
            <View style={styles.belovedRow}>
              {beloved.map((c) => (
                <Pressable
                  key={c.id}
                  accessibilityRole="button"
                  accessibilityLabel={copy.readOpenSurah(c.nameSimple)}
                  onPress={() => {
                    void haptics.select();
                    router.push(`/reader/${c.id}`);
                  }}
                  style={({ pressed }) => [
                    styles.belovedPill,
                    { backgroundColor: j.card, borderColor: j.goldBadge },
                    pressed && styles.belovedPressed,
                  ]}
                >
                  <Text
                    accessibilityLanguage="ar"
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.3}
                    style={[styles.belovedArabic, { color: j.goldText }]}
                  >
                    {c.nameArabic}
                  </Text>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.8}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[styles.belovedName, { color: j.ink }]}
                  >
                    {c.nameSimple}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}
        <OrnamentDivider />
        {list}
      </View>
      </Column>
    </LargeTitle>
  );
}

/** The inline "Find a surah" field from the Surahs board: it narrows the surah list below as you type. */
export function FindSurah({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  const j = useJariya();
  return (
    <View style={[styles.find, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
      <Icon name="search" color={j.soft} size={20} />
      <TextInput
        testID="read-find-surah"
        accessibilityLabel={readText.readFindSurah}
        placeholder={readText.readFindSurah}
        placeholderTextColor={j.soft}
        value={value}
        onChangeText={onChange}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        clearButtonMode="never"
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={[styles.findInput, { color: j.ink }]}
      />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel={readText.readClearFind} hitSlop={8} onPress={() => onChange('')} style={styles.findClear}>
          <Icon name="close" color={j.soft} size={18} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** `open` shows every group while a search narrows the list, so a match is never hidden in a closed juz. */
function SurahGroups({ chapters, juzs, reads, open = false }: { chapters: Chapter[]; juzs: Juz[]; reads: Map<number, ChapterRead>; open?: boolean }) {
  const j = useJariya();
  const arabicNames = useStudyPrefs((s) => s.arabicNames);
  const groups: JuzRow[] = open ? surahsByStartingJuz(chapters, juzs) : juzRows(chapters, juzs);
  const [collapsed, setCollapsed] = useState<Set<number>>(() => new Set());
  if (groups.length === 0) return <View style={styles.pending} />;
  return (
    <View style={styles.groups}>
      {groups.map((group) => {
        if (group.within) {
          return (
            <Text key={group.juz} testID={`juz-note-${group.juz}`} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.juzNote, { color: j.muted }]}>
              {copy.readJuzNoStart(group.juz, group.within.nameSimple)}
            </Text>
          );
        }
        const isCollapsed = !open && collapsed.has(group.juz);
        const finished = group.chapters.filter((c) => (reads.get(c.id)?.read ?? 0) >= c.versesCount).length;
        return (
          <View key={group.juz} style={styles.group}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.readJuzToggle(group.juz, !isCollapsed)}
              accessibilityState={{ expanded: !isCollapsed }}
              onPress={() =>
                setCollapsed((previous) => {
                  const next = new Set(previous);
                  if (next.has(group.juz)) next.delete(group.juz);
                  else next.add(group.juz);
                  return next;
                })
              }
              style={styles.groupHeader}
            >
              <View style={styles.groupTitleRow}>
                <Text style={[styles.groupDiamond, { color: j.goldText }]}>◆</Text>
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.groupTitle, { color: j.ink }]}>{copy.readJuzN(group.juz)}</Text>
                {finished > 0 ? (
                  <Text testID={`juz-progress-${group.juz}`} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.groupProgress, { color: j.goldText }]}>
                    {copy.readJuzProgress(finished, group.chapters.length)}
                  </Text>
                ) : null}
              </View>
              {isCollapsed ? (
                <View style={styles.chevronIcon}>
                  <Icon name="chevron" color={j.soft} size={16} />
                </View>
              ) : (
                <Text style={[styles.chevron, { color: j.soft }]}>⌄</Text>
              )}
            </Pressable>
            {!isCollapsed && (
              <Glass radius={24} style={styles.groupCard} testID={`surah-group-${group.juz}`}>
                {group.chapters.map((chapter, index) => {
                  const sub = surahSubtitle(chapter, reads.get(chapter.id));
                  return (
                  <View key={chapter.id}>
                    {index > 0 && <View style={[styles.divider, { backgroundColor: j.glassEdge }]} />}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={copy.readSurahRow(chapter.id, chapter.nameSimple, sub.fraction > 0 ? sub.text : surahDescriptor(chapter), chapter.firstPage)}
                      onPress={() => {
                        void haptics.select();
                        router.push(sub.verse ? `/reader/${chapter.id}?verse=${sub.verse}` : `/reader/${chapter.id}`);
                      }}
                      style={({ pressed }) => [styles.surahRow, pressed && { opacity: 0.72 }]}
                    >
                      <SurahMedallion n={chapter.id} fraction={sub.fraction} />
                      <View style={styles.surahNames}>
                        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.surahTitle, { color: j.ink }]}>
                          {chapter.nameSimple}
                        </Text>
                        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.surahSubtitle, { color: sub.fraction > 0 ? j.goldText : j.muted }]}>
                          {sub.fraction > 0 ? sub.text : surahDescriptor(chapter)}
                        </Text>
                      </View>
                      <View style={styles.surahRight}>
                        {arabicNames ? (
                          <Text accessibilityLanguage="ar" style={[styles.arabicName, { color: j.accent }]}>
                            {chapter.nameArabic}
                          </Text>
                        ) : null}
                        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.page, { color: j.muted }]}>
                          {copy.readPageN(chapter.firstPage)}
                        </Text>
                      </View>
                    </Pressable>
                  </View>
                  );
                })}
              </Glass>
            )}
          </View>
        );
      })}
    </View>
  );
}

function JuzStarts({ juzs, chapters }: { juzs: Juz[]; chapters: Chapter[] }) {
  return (
    <View style={styles.groups}>
      {juzs
        .slice()
        .sort((a, b) => a.number - b.number)
        .map((juz) => {
          const start = juzStart(juz);
          const chapter = start && chapters.find((item) => item.id === start.chapter);
          return start && chapter ? <JuzStartSection key={juz.number} juz={juz} chapter={chapter} verse={start.verse} /> : null;
        })}
    </View>
  );
}

function JuzStartSection({ juz, chapter, verse }: { juz: Juz; chapter: Chapter; verse: number }) {
  const j = useJariya();
  const verseKey = `${chapter.id}:${verse}`;
  const preview = useVerseByKey(verseKey);
  return (
    <View style={styles.group}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.groupTitle, { color: j.ink }]}>{copy.readJuzN(juz.number)}</Text>
      <Glass radius={24} style={styles.groupCard} testID={`juz-group-${juz.number}`}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.readJuzStartsAt(juz.number, chapter.nameSimple, `${chapter.id}:${verse}`)}
          onPress={() => router.push(`/reader/${chapter.id}?verse=${verse}`)}
          style={styles.juzRow}
        >
          <View style={styles.juzNames}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.surahTitle, { color: j.ink }]}>{copy.readJuzStart(juz.number)}</Text>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.surahSubtitle, { color: j.muted }]}>
              {`${chapter.nameSimple} ${chapter.nameArabic} · ${chapter.id}:${verse}`}
            </Text>
            {preview.data?.textUthmani ? (
              <Text accessibilityLanguage="ar" numberOfLines={1} style={[styles.ayahPreview, { color: j.ink }]}>
                {preview.data.textUthmani}
              </Text>
            ) : null}
          </View>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.page, { color: j.soft }]}>
            {preview.data?.pageNumber || chapter.firstPage}
          </Text>
        </Pressable>
      </Glass>
    </View>
  );
}

const styles = StyleSheet.create({
  switch: { padding: 3 },
  pending: { minHeight: 140 },
  content: { gap: 18, paddingTop: 8 },
  switchRow: { flexDirection: 'row', gap: 3 },
  segment: { flex: 1, minHeight: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  segmentText: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
  groups: { gap: 16 },
  juzNote: { ...textSize.footnote, fontFamily: 'Inter-Regular' },
  group: { gap: 8 },
  groupHeader: { minHeight: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  groupTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  groupDiamond: { fontSize: 10 },
  groupProgress: { fontFamily: 'Inter-Medium', fontSize: 12.5 },
  groupTitle: { fontFamily: 'Inter-SemiBold', fontSize: 17 },
  chevron: { fontFamily: 'Inter-Medium', fontSize: 22, paddingHorizontal: 8 },
  chevronIcon: { paddingHorizontal: 8 },
  groupCard: { overflow: 'hidden' },
  divider: { height: StyleSheet.hairlineWidth, marginStart: 72 },
  surahRow: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  // The prototype's number square: 44, radius 14, on the tint.
  surahNames: { flex: 1, gap: 3 },
  surahNameLine: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  surahTitle: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  surahRight: { alignItems: 'flex-end', gap: 2 },
  arabicName: { fontFamily: 'AmiriQuran', fontSize: 22, writingDirection: 'rtl' },
  surahSubtitle: { fontFamily: 'Inter-Regular', fontSize: 13 },
  page: { fontFamily: 'Inter-Medium', fontSize: 12 },
  quarterNote: { fontFamily: 'Inter-Regular', fontSize: 13, marginBottom: 2 },
  juzRow: { minHeight: 78, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18, paddingVertical: 12 },
  juzNames: { flex: 1, gap: 3 },
  ayahPreview: { fontFamily: 'AmiriQuran', fontSize: 17, writingDirection: 'rtl' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bookmarkBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  belovedWrap: { gap: 8 },
  belovedLabel: { fontFamily: 'Inter-SemiBold', fontSize: 11.5, letterSpacing: 0.7, textTransform: 'uppercase' },
  // One row of equal tiles: Arabic name over its English name. Wraps to two rows only at very large text sizes.
  belovedRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  belovedPill: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 72,
    minHeight: 58,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  belovedPressed: { opacity: 0.6, transform: [{ scale: 0.97 }] },
  belovedName: { fontFamily: 'Inter-SemiBold', fontSize: 12.5, lineHeight: 16 },
  belovedArabic: { fontFamily: 'NotoKufiArabic-Regular', fontSize: 15, lineHeight: 24, writingDirection: 'rtl' },
  find: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 16, borderRadius: 24, borderWidth: 1 },
  findInput: { flex: 1, minWidth: 0, minHeight: 44, fontFamily: 'Inter-Regular', fontSize: 15 },
  findClear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginEnd: -12 },
  noMatch: { fontFamily: 'Inter-Regular', fontSize: 15, textAlign: 'center', paddingVertical: 24 },
});
