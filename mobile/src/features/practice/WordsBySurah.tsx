import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useActiveLearnerId, useChapters } from '../../api/queries';
import { recentReads, useReadingStats } from '../../api/reading';
import type { ChapterRead } from '../../api/types';
import { copy } from '../../copy';
import { relativeDay } from '../read/relativeDay';
import { useJariya } from '../../theme/theme';
import { Card } from '../../ui/sand/Card';
import { Column } from '../../ui/sand/Column';
import { SandButton } from '../../ui/sand/SandButton';
import { StarBadge } from '../../ui/sand/StarBadge';

interface Choice {
  chapter: number;
  from: number;
  to: number;
}

const leave = () => (router.canGoBack() ? router.back() : router.replace('/memorize'));

function Stepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  const j = useJariya();
  const step = (d: 1 | -1) => {
    const next = Math.min(max, Math.max(min, value + d));
    if (next !== value) onChange(next);
  };
  return (
    <View style={styles.stepperRow}>
      <Text maxFontSizeMultiplier={1.3} style={[styles.stepperLabel, { color: j.ink }]}>
        {label}
      </Text>
      <View style={styles.stepperControls}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Decrease ${label.toLowerCase()}`}
          accessibilityState={{ disabled: value <= min }}
          onPress={() => step(-1)}
          style={styles.stepperButton}
        >
          <Text style={[styles.stepperGlyph, { color: j.ink }]}>−</Text>
        </Pressable>
        <Text maxFontSizeMultiplier={1.3} style={[styles.stepperValue, { color: j.ink }]}>
          {value}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Increase ${label.toLowerCase()}`}
          accessibilityState={{ disabled: value >= max }}
          onPress={() => step(1)}
          style={styles.stepperButton}
        >
          <Text style={[styles.stepperGlyph, { color: j.ink }]}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

function RecentCard({ read, name, selected, onPress }: { read: ChapterRead; name: string; selected: boolean; onPress: () => void }) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${name}, ${copy.versesRange(1, read.lastVerse)}, ${relativeDay(read.lastDate)}`}
      onPress={onPress}
      style={[styles.recentCard, selected && { borderColor: j.accent, borderWidth: 2 }]}
    >
      <Card style={styles.recentCardInner}>
        <StarBadge n={read.chapter} size={34} />
        <View style={styles.recentText}>
          <Text maxFontSizeMultiplier={1.3} style={[styles.recentTitle, { color: j.ink }]}>
            {name}
          </Text>
          <Text maxFontSizeMultiplier={1.3} style={[styles.recentSubtitle, { color: j.soft }]}>
            {`${copy.versesRange(1, read.lastVerse)} · ${relativeDay(read.lastDate)}`}
          </Text>
        </View>
      </Card>
    </Pressable>
  );
}

/** Choose a surah to practise, from a recent reading or a custom range (spec §6.5). */
export function WordsBySurah() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const learnerId = useActiveLearnerId();
  const stats = useReadingStats(learnerId);
  const chapters = useChapters();
  const recents = recentReads(stats.data, 5);

  const [chosen, setChosen] = useState<Choice | null>(null);
  const [customChapter, setCustomChapter] = useState(1);
  const [customFrom, setCustomFrom] = useState(1);
  const [customTo, setCustomTo] = useState(1);
  const versesCountOf = (chapter: number) => chapters.data?.find((c) => c.id === chapter)?.versesCount ?? 286;

  const applyCustom = (chapter: number, from: number, to: number) => {
    const vc = versesCountOf(chapter);
    const clampedFrom = Math.min(Math.max(from, 1), vc);
    const clampedTo = Math.max(clampedFrom, Math.min(to, vc));
    setCustomChapter(chapter);
    setCustomFrom(clampedFrom);
    setCustomTo(clampedTo);
    setChosen({ chapter, from: clampedFrom, to: clampedTo });
  };

  const start = () => {
    if (!chosen) return;
    router.push(`/practice/length?mode=meaning&chapter=${chosen.chapter}&from=${chosen.from}&to=${chosen.to}`);
  };

  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={copy.readerBack} onPress={leave} style={styles.back}>
          <Text style={[styles.backText, { color: j.accent }]}>‹ {copy.readerBack}</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        <Column wide style={styles.stack}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} style={[styles.title, { color: j.ink }]}>
            {copy.wordsBySurah}
          </Text>
          <Text maxFontSizeMultiplier={1.3} style={[styles.intro, { color: j.soft }]}>
            {copy.wordsBySurahIntro}
          </Text>

          {recents.length > 0 && (
            <>
              <Text maxFontSizeMultiplier={1.3} style={[styles.sectionLabel, { color: j.soft }]}>
                {copy.recentReadingsLabel}
              </Text>
              {recents.map((r) => {
                const name = chapters.data?.find((c) => c.id === r.chapter)?.nameSimple ?? `Surah ${r.chapter}`;
                const selected = chosen?.chapter === r.chapter && chosen.from === 1 && chosen.to === r.lastVerse;
                return (
                  <RecentCard
                    key={r.chapter}
                    read={r}
                    name={name}
                    selected={selected}
                    onPress={() => {
                      setChosen({ chapter: r.chapter, from: 1, to: r.lastVerse });
                      setCustomChapter(r.chapter);
                      setCustomFrom(1);
                      setCustomTo(r.lastVerse);
                    }}
                  />
                );
              })}
            </>
          )}

          <Text maxFontSizeMultiplier={1.3} style={[styles.sectionLabel, { color: j.soft }]}>
            {copy.customRangeLabel}
          </Text>
          <Card style={styles.customCard}>
            <Stepper label={copy.practiceSurahLabel} value={customChapter} min={1} max={114} onChange={(v) => applyCustom(v, customFrom, customTo)} />
            <Stepper label={copy.fromAyah} value={customFrom} min={1} max={versesCountOf(customChapter)} onChange={(v) => applyCustom(customChapter, v, customTo)} />
            <Stepper label={copy.toAyah} value={customTo} min={customFrom} max={versesCountOf(customChapter)} onChange={(v) => applyCustom(customChapter, customFrom, v)} />
          </Card>
        </Column>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        <SandButton label={copy.startPractice} variant={chosen ? 'filled' : 'outline'} disabled={!chosen} onPress={start} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { minHeight: 52, justifyContent: 'center', paddingHorizontal: 12 },
  back: { minHeight: 44, justifyContent: 'center' },
  backText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  body: { paddingBottom: 24 },
  stack: { gap: 14, paddingTop: 4 },
  title: { fontFamily: 'Sora-SemiBold', fontSize: 24 },
  intro: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 21 },
  sectionLabel: { fontFamily: 'Inter-Medium', fontSize: 13, letterSpacing: 0.4, textTransform: 'uppercase', marginTop: 8 },
  recentCard: { borderRadius: 24, borderWidth: 2, borderColor: 'transparent' },
  recentCardInner: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  recentText: { flex: 1 },
  recentTitle: { fontFamily: 'Sora-SemiBold', fontSize: 16 },
  recentSubtitle: { fontFamily: 'Inter-Regular', fontSize: 13, marginTop: 2 },
  customCard: { padding: 8, gap: 4 },
  stepperRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  stepperLabel: { fontFamily: 'Inter-Regular', fontSize: 16 },
  stepperControls: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepperButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  stepperGlyph: { fontFamily: 'Inter-Medium', fontSize: 22 },
  stepperValue: { fontFamily: 'Inter-SemiBold', fontSize: 17, minWidth: 32, textAlign: 'center' },
  footer: { paddingHorizontal: 20, paddingTop: 12 },
});
