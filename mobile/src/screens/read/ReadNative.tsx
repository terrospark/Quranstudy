import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useActiveLearnerId, useChapters, useJuzs, usePageVerses, useVerses } from '../../api/queries';
import { chapterReads, useReadingStats } from '../../api/reading';
import type { Chapter, Juz } from '../../api/types';
import { haptics } from '../../haptics';
import { useReaderSettings } from '../../features/reader/readerSettings';
import { juzStart } from '../../features/reader/JuzList';
import { openReader } from '../../features/reader/SurahList';
import { useReaderPosition } from '../../state/readerPosition';
import { useJariya } from '../../theme/theme';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Card } from '../../ui/primitives/Card';
import { EditorialHeading, SectionLabel } from '../../ui/primitives/EditorialText';
import { NumberMark } from '../../ui/primitives/NumberMark';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { LargeTitle, restoreOffset } from '../../ui/LargeTitle';
import { useTabContentInset } from '../../ui/NowPlaying';
import { MAX_FONT_SCALE } from '../../theme/type';
import { useFirstFocus } from '../../ui/useFirstFocus';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSharedValue } from 'react-native-reanimated';
import type { ScrollViewInstance } from 'react-native';
import { SfSymbol } from '../../ui/native/Symbol';

type Index = 'surah' | 'juz' | 'page';
type Destination = 'surah' | 'juz' | 'page' | 'ayah';
const PAGE_COUNT = 604;
const PAGE_BATCH_SIZE = 50;
const INDEX_LABELS: Record<Index, string> = { surah: 'Surahs', juz: 'Juz', page: 'Pages' };
const DESTINATIONS: readonly { key: Destination; label: string; placeholder: string }[] = [
  { key: 'surah', label: 'Surah', placeholder: 'Surah number' },
  { key: 'juz', label: 'Juz', placeholder: 'Juz number' },
  { key: 'page', label: 'Page', placeholder: 'Page number' },
  { key: 'ayah', label: 'Ayah key', placeholder: 'For example, 18:46' },
];

function pathPosition(path: string | null): { chapter: number; verse?: number } | null {
  const match = path?.match(/^\/reader\/(\d+)(?:\?verse=(\d+))?/);
  if (!match) return null;
  const chapter = Number(match[1]);
  const verse = match[2] ? Number(match[2]) : undefined;
  return chapter >= 1 && chapter <= 114 ? { chapter, ...(verse ? { verse } : {}) } : null;
}

function plainTranslation(text: string): string {
  return text.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').trim();
}

function ContinueCard({ chapters }: { chapters: Chapter[] | undefined }) {
  const j = useJariya();
  const learnerId = useActiveLearnerId();
  const stats = useReadingStats(learnerId);
  const path = useReaderPosition((s) => s.lastReaderPath);
  const position = pathPosition(path);
  const chapter = chapters?.find((c) => c.id === position?.chapter);
  const read = stats.data?.chapters.find((r) => r.chapter === position?.chapter);
  const verseNumber = position?.verse ?? read?.lastVerse ?? 1;
  const translationId = useReaderSettings((s) => s.translationId);
  const verses = useVerses(position?.chapter ?? 0, translationId);
  const verse = verses.data?.find((v) => v.verseNumber === verseNumber);

  if (!position || !chapter) return null;
  const destination = path ?? `/reader/${position.chapter}${position.verse ? `?verse=${position.verse}` : ''}`;
  const translation = verse?.translations[0]?.text;
  const resume = () => openReader(destination);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Continue reading ${chapter.nameSimple}, ${position.chapter}:${verseNumber}`}
      onPress={resume}
      style={styles.continueCard}
      testID="read-continue-card"
    >
      <Card>
        <View style={styles.continueContent}>
          <View style={styles.continueTop}>
            <SectionLabel>Continue</SectionLabel>
            <View style={styles.resumeButton}>
              <Text style={[styles.resume, { color: j.accent }]}>Resume</Text>
            </View>
          </View>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.continueTitle, { color: j.ink }]}>
            {chapter.nameSimple} · {position.chapter}:{verseNumber}
          </Text>
          {translation ? (
            <Text numberOfLines={2} ellipsizeMode="tail" style={[styles.translation, { color: j.soft }]}>
              {plainTranslation(translation)}
            </Text>
          ) : (
            <View style={styles.translationLoading}>
              <ActivityIndicator size="small" color={j.accent} />
            </View>
          )}
        </View>
      </Card>
    </Pressable>
  );
}

function SurahRows({ chapters, ready }: { chapters: Chapter[] | undefined; ready: boolean }) {
  const j = useJariya();
  const learnerId = useActiveLearnerId();
  const stats = useReadingStats(learnerId);
  if (!ready || !chapters) return <LoadingRows />;
  const reads = chapterReads(stats.data);

  return (
    <View>
      {chapters.map((chapter) => {
        const read = reads.get(chapter.id);
        const fraction = read ? Math.min(1, read.read / chapter.versesCount) : 0;
        const place = chapter.revelationPlace === 'madinah' ? 'Madinah' : 'Makkah';
        return (
          <View key={chapter.id}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${chapter.id}. ${chapter.nameSimple}, ${chapter.translatedName}, ${chapter.versesCount} ayahs`}
              onPress={() => openReader(`/reader/${chapter.id}${read && read.read < chapter.versesCount ? `?verse=${Math.min(read.lastVerse + 1, chapter.versesCount)}` : ''}`)}
              style={[styles.row, { borderBottomColor: j.outline }]}
            >
              <NumberMark n={chapter.id} />
              <View style={styles.rowNames}>
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.rowTitle, { color: j.ink }]}>{chapter.nameSimple}</Text>
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.rowSubtitle, { color: j.soft }]}>
                  {`${chapter.versesCount} āyāt · ${place}`}
                </Text>
              </View>
              <Text accessibilityLanguage="ar" style={[styles.arabic, { color: j.ink }]}>{chapter.nameArabic}</Text>
            </Pressable>
            {fraction > 0 && fraction < 1 ? (
              <View style={styles.progressTrack}>
                <View testID={`surah-progress-${chapter.id}`} style={[styles.progressFill, { width: `${fraction * 100}%`, backgroundColor: j.accent }]} />
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

function JuzRows({ juzs, ready }: { juzs: Juz[] | undefined; ready: boolean }) {
  const j = useJariya();
  if (!ready || !juzs) return <LoadingRows />;
  return (
    <View>
      {juzs.map((juz) => {
        const start = juzStart(juz);
        return (
          <Pressable
            key={juz.number}
            accessibilityRole="button"
            accessibilityLabel={`Juz ${juz.number}${start ? `, starts at ${start.chapter}:${start.verse}` : ''}`}
            disabled={!start}
            onPress={() => start && openReader(`/reader/${start.chapter}?verse=${start.verse}`)}
            style={[styles.row, { borderBottomColor: j.outline }]}
          >
            <NumberMark n={juz.number} />
            <View style={styles.rowNames}>
              <Text style={[styles.rowTitle, { color: j.ink }]}>{`Juz ${juz.number}`}</Text>
              {start ? <Text style={[styles.rowSubtitle, { color: j.soft }]}>{`Starts at ${start.chapter}:${start.verse}`}</Text> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

function PageRows({ ready }: { ready: boolean }) {
  const j = useJariya();
  const [visibleCount, setVisibleCount] = useState(PAGE_BATCH_SIZE);
  if (!ready) return <LoadingRows />;
  const nextCount = Math.min(visibleCount + PAGE_BATCH_SIZE, PAGE_COUNT);
  return (
    <View>
      {Array.from({ length: visibleCount }, (_, i) => i + 1).map((page) => (
        <Pressable
          key={page}
          accessibilityRole="button"
          accessibilityLabel={`Page ${page}`}
          onPress={() => router.push(`/reader/page/${page}`)}
          style={[styles.row, { borderBottomColor: j.outline }]}
        >
          <NumberMark n={page} />
          <Text style={[styles.rowTitle, { color: j.ink }]}>{`Page ${page}`}</Text>
        </Pressable>
      ))}
      {visibleCount < PAGE_COUNT ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Show pages ${visibleCount + 1} through ${nextCount}`}
          onPress={() => setVisibleCount(nextCount)}
          style={[styles.morePages, { borderColor: j.outline }]}
        >
          <Text style={[styles.rowTitle, { color: j.accent }]}>More pages</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function LoadingRows() {
  const j = useJariya();
  return <ActivityIndicator accessibilityLabel="Loading index" color={j.accent} style={styles.loading} />;
}

export function ReadIndexMenuSheet({ visible, onClose, selected, onSelect }: { visible: boolean; onClose: () => void; selected: Index; onSelect: (index: Index) => void }) {
  const j = useJariya();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.modalScrim} onPress={onClose}>
        <View style={[styles.indexMenu, { backgroundColor: j.card, borderColor: j.outline }]}>
          {(Object.keys(INDEX_LABELS) as Index[]).map((index) => (
            <Pressable
              key={index}
              accessibilityRole="button"
              accessibilityState={{ selected: selected === index }}
              onPress={() => {
                void haptics.select();
                onSelect(index);
                onClose();
              }}
              style={[styles.menuItem, { borderBottomColor: j.outline }]}
            >
              <Text style={[styles.menuText, { color: selected === index ? j.accent : j.ink }]}>{INDEX_LABELS[index]}</Text>
            </Pressable>
          ))}
        </View>
      </Pressable>
    </Modal>
  );
}

export function ReadIndexMenuButton({ selected, onPress }: { selected: Index; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${INDEX_LABELS[selected]}, choose index`}
      accessibilityHint="Choose Surahs, Juz, or Pages"
      onPress={onPress}
      style={styles.indexButton}
    >
      <SectionLabel>{INDEX_LABELS[selected]} ▾</SectionLabel>
    </Pressable>
  );
}

export function ReadGoToSheet({ visible, onClose, chapters, juzs }: { visible: boolean; onClose: () => void; chapters: Chapter[] | undefined; juzs: Juz[] | undefined }) {
  const j = useJariya();
  const [destination, setDestination] = useState<Destination>('surah');
  const [value, setValue] = useState('');
  const translationId = useReaderSettings((s) => s.translationId);
  const targetPage = destination === 'page' && /^\d+$/.test(value) ? Number(value) : 0;
  const page = usePageVerses(targetPage, translationId);
  const pageReady = useMemo(() => page.data?.[0]?.verseKey, [page.data]);
  const number = Number(value);
  const validNumber = Number.isInteger(number) && number > 0;
  const ayah = value.match(/^\s*(\d{1,3}):(\d{1,3})\s*$/);
  const enabled = destination === 'ayah'
    ? !!ayah && Number(ayah[1]) <= 114 && Number(ayah[2]) > 0
    : validNumber && (destination !== 'page' || number <= PAGE_COUNT)
      && (destination !== 'surah' || number <= 114)
      && (destination !== 'juz' || !!juzs?.some((entry) => entry.number === number));

  const go = () => {
    if (destination === 'ayah' && ayah) {
      const chapter = chapters?.find((entry) => entry.id === Number(ayah[1]));
      if (chapter && Number(ayah[2]) <= chapter.versesCount) openReader(`/reader/${ayah[1]}?verse=${ayah[2]}`);
      else return;
    } else if (destination === 'surah' && enabled) {
      openReader(`/reader/${number}`);
    } else if (destination === 'juz' && enabled) {
      const start = juzStart(juzs!.find((entry) => entry.number === number)!);
      if (start) openReader(`/reader/${start.chapter}?verse=${start.verse}`);
      else return;
    } else if (destination === 'page' && enabled && pageReady) {
      const [chapter, verse] = pageReady.split(':');
      openReader(`/reader/${chapter}?verse=${verse}`);
    } else {
      return;
    }
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheetRoot}>
        <Pressable accessibilityLabel="Close Go to sheet" style={styles.modalScrim} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
          <View style={[styles.grabber, { backgroundColor: j.muted }]} />
          <EditorialHeading>Go to</EditorialHeading>
          <View accessibilityRole="tablist" style={styles.destinationRow}>
            {DESTINATIONS.map((item) => (
              <Pressable
                key={item.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: destination === item.key }}
                onPress={() => { setDestination(item.key); setValue(''); }}
                style={[styles.destination, { borderColor: destination === item.key ? j.accent : j.outline, backgroundColor: j.card }]}
              >
                <Text style={[styles.destinationText, { color: destination === item.key ? j.accent : j.soft }]}>{item.label}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            accessibilityLabel={DESTINATIONS.find((item) => item.key === destination)?.placeholder}
            autoCapitalize="none"
            keyboardType={destination === 'ayah' ? 'numbers-and-punctuation' : 'number-pad'}
            onChangeText={setValue}
            onSubmitEditing={go}
            placeholder={DESTINATIONS.find((item) => item.key === destination)?.placeholder}
            placeholderTextColor={j.muted}
            returnKeyType="go"
            value={value}
            style={[styles.input, { color: j.ink, borderColor: j.outline, backgroundColor: j.bg }]}
          />
          <ActionButton disabled={!enabled || (destination === 'page' && !pageReady)} label="Go" onPress={go} variant="filled" />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function HeaderActions({ onGoTo }: { onGoTo: () => void }) {
  const j = useJariya();
  return (
    <View style={styles.headerActions}>
      <Pressable accessibilityRole="button" accessibilityLabel="Search" onPress={() => router.navigate('/search')} style={styles.headerAction}>
        <SfSymbol name="search" color={j.ink} size={22} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Go to" onPress={onGoTo} style={[styles.goToButton, { backgroundColor: j.accent }]}>
        <Text style={[styles.goToText, { color: j.buttonInk }]}>Go to</Text>
      </Pressable>
    </View>
  );
}

export function ReadNative() {
  const [index, setIndex] = useState<Index>('surah');
  const [goToVisible, setGoToVisible] = useState(false);
  const [indexMenuVisible, setIndexMenuVisible] = useState(false);
  const contentInset = useTabContentInset();
  const ready = useFirstFocus();
  const insets = useSafeAreaInsets();
  const chapters = useChapters();
  const juzs = useJuzs();
  const scrollY = useSharedValue(0);
  const scrollRef = useRef<ScrollViewInstance | null>(null);

  return (
    <>
      <LargeTitle
        title="Read"
        right={<HeaderActions onGoTo={() => setGoToVisible(true)} />}
        bottomInset={contentInset}
        scrollRef={scrollRef}
        scrollY={scrollY}
        pinned={<ReadIndexMenuButton selected={index} onPress={() => setIndexMenuVisible(true)} />}
      >
        {chapters.error ? (
          <Text style={styles.error}>Could not load surahs.</Text>
        ) : (
          <>
            <ContinueCard chapters={chapters.data} />
            {index === 'surah' ? <SurahRows chapters={chapters.data} ready={ready} /> : null}
            {index === 'juz' ? <JuzRows juzs={juzs.data} ready={ready} /> : null}
            {index === 'page' ? <PageRows ready={ready} /> : null}
          </>
        )}
      </LargeTitle>
      <ReadGoToSheet visible={goToVisible} onClose={() => setGoToVisible(false)} chapters={chapters.data} juzs={juzs.data} />
      <ReadIndexMenuSheet visible={indexMenuVisible} onClose={() => setIndexMenuVisible(false)} selected={index} onSelect={(next) => {
        setIndex(next);
        restoreOffset(scrollRef, 0, insets.top);
      }} />
    </>
  );
}

const styles = StyleSheet.create({
  continueCard: { marginHorizontal: 20, marginTop: 8, marginBottom: 22 },
  continueContent: { padding: 16 },
  continueTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  resumeButton: { minWidth: 44, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  resume: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
  continueTitle: { fontFamily: 'Inter-Medium', fontSize: 16, marginTop: 6 },
  translation: { fontFamily: 'CrimsonPro-Regular', fontSize: 17, lineHeight: 23, marginTop: 7 },
  translationLoading: { height: 44, justifyContent: 'center', alignItems: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68, paddingHorizontal: 20, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  rowNames: { flex: 1, gap: 3 },
  rowTitle: { fontFamily: 'Inter-Medium', fontSize: 16 },
  rowSubtitle: { fontFamily: 'Inter-Regular', fontSize: 13 },
  arabic: { fontFamily: 'NotoKufiArabic-Regular', fontSize: 20, textAlign: 'right', writingDirection: 'rtl' },
  progressTrack: { height: 2, marginLeft: 60, marginRight: 20 },
  progressFill: { height: 2 },
  morePages: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  loading: { paddingVertical: 36 },
  indexButton: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  modalScrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.28)' },
  indexMenu: { position: 'absolute', top: 110, left: 20, minWidth: 180, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, overflow: 'hidden' },
  menuItem: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  menuText: { fontFamily: 'Inter-Medium', fontSize: 15 },
  sheetRoot: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24, gap: 16 },
  grabber: { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 2 },
  destinationRow: { flexDirection: 'row', gap: 6 },
  destination: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: 12 },
  destinationText: { fontFamily: 'Inter-Medium', fontSize: 12 },
  input: { minHeight: 48, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, paddingHorizontal: 14, fontFamily: 'Inter-Regular', fontSize: 16 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerAction: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  goToButton: { minHeight: 44, minWidth: 62, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  goToText: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
  error: { paddingHorizontal: 20, paddingVertical: 24 },
});
