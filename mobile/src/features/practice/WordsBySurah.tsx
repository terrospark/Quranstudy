import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ChapterRead } from '../../api/types';
import { copy } from '../../copy';
import { relativeDay } from '../read/relativeDay';
import { useJariya } from '../../theme/theme';
import { Card } from '../../ui/primitives/Card';
import { Column } from '../../ui/primitives/Column';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { NumberMark } from '../../ui/primitives/NumberMark';
import { useWordsBySurah } from './useWordsBySurah';
import { MAX_FONT_SCALE } from '../../theme/type';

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
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.stepperLabel, { color: j.ink }]}>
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
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.stepperValue, { color: j.ink }]}>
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
        <NumberMark n={read.chapter} size={34} />
        <View style={styles.recentText}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.recentTitle, { color: j.ink }]}>
            {name}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.recentSubtitle, { color: j.soft }]}>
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
  const w = useWordsBySurah();
  const { custom } = w;

  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={copy.readerBack} onPress={w.back} style={styles.back}>
          <Text style={[styles.backText, { color: j.accent }]}>‹ {copy.readerBack}</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        <Column wide style={styles.stack}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
            {copy.wordsBySurah}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.intro, { color: j.soft }]}>
            {copy.wordsBySurahIntro}
          </Text>

          {w.recents.length > 0 && (
            <>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.sectionLabel, { color: j.soft }]}>
                {copy.recentReadingsLabel}
              </Text>
              {w.recents.map((r) => (
                <RecentCard key={r.read.chapter} read={r.read} name={r.name} selected={r.selected} onPress={r.choose} />
              ))}
            </>
          )}

          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.sectionLabel, { color: j.soft }]}>
            {copy.customRangeLabel}
          </Text>
          <Card style={styles.customCard}>
            <Stepper label={copy.practiceSurahLabel} value={custom.chapter} min={1} max={114} onChange={custom.setChapter} />
            <Stepper label={copy.fromAyah} value={custom.from} min={1} max={custom.versesCount} onChange={custom.setFrom} />
            <Stepper label={copy.toAyah} value={custom.to} min={custom.from} max={custom.versesCount} onChange={custom.setTo} />
          </Card>
        </Column>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        <ActionButton label={copy.startPractice} variant={w.canStart ? 'filled' : 'outline'} disabled={!w.canStart} onPress={w.start} />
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
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 24 },
  intro: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 21 },
  sectionLabel: { fontFamily: 'Inter-Medium', fontSize: 13, letterSpacing: 0.4, textTransform: 'uppercase', marginTop: 8 },
  recentCard: { borderRadius: 24, borderWidth: 2, borderColor: 'transparent' },
  recentCardInner: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  recentText: { flex: 1 },
  recentTitle: { fontFamily: 'Fraunces-SemiBold', fontSize: 16 },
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
