import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import type { VocabSummary } from '../../api/vocab';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { Icon } from '../../ui/icons';
import { Card } from '../../ui/primitives/Card';

interface RowsProps {
  summary: VocabSummary | undefined;
  dueCount: number;
  onQuick: () => void;
  onWords: () => void;
  onAudio: () => void;
  onReview: () => void;
  onWordsBySurah: () => void;
  onWordPath: () => void;
}

/** Every other way to practise, one row each in one card. */
export function PracticeRows({ summary, dueCount, onQuick, onWords, onAudio, onReview, onWordsBySurah, onWordPath }: RowsProps) {
  const j = useJariya();
  const allKnown = !!summary && summary.total > 0 && summary.mastered === summary.total;
  const masteredShare = summary?.coverage.mastered ?? 0;
  const learningShare = summary?.coverage.learning ?? 0;
  const shareTotal = masteredShare + learningShare;
  const scale = Math.max(1, shareTotal);
  const masteredWidth = masteredShare / scale;
  const learningWidth = learningShare / scale;
  const newWidth = Math.max(0, 1 - masteredWidth - learningWidth);
  const wordsLine = summary
    ? copy.wordsCoverageLine(summary.mastered + summary.learning, summary.total, shareTotal)
    : undefined;
  return (
    <View style={styles.rows}>
      <Card style={styles.practice}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.cardTitle, styles.practiceTitle, { color: j.ink }]}>
          {copy.wordsMoreWays}
        </Text>
        <PracticeRow first label={copy.wordPathTitle} subtitle={copy.wordPathSubtitle} onPress={onWordPath} />
        <PracticeRow label={copy.wordsBySurah} subtitle={copy.wordsBySurahIntro} onPress={onWordsBySurah} />
        <PracticeRow label={copy.quickPractice} subtitle={allKnown ? copy.wordsAllKnown : copy.quickPracticeBody} onPress={onQuick} />
        <PracticeRow label={copy.audioQuestions} onPress={onAudio} />
        <PracticeRow
          label={copy.reviewAndStrengthen}
          subtitle={dueCount > 0 ? copy.dueCount(dueCount) : undefined}
          onPress={onReview}
        />
        <PracticeRow label={copy.allWordsTitle} subtitle={wordsLine} onPress={onWords}>
          {summary && (
            <View
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={copy.wordsCoverageBarLabel(masteredWidth, learningWidth, newWidth)}
              accessibilityValue={{ min: 0, max: summary.total, now: summary.mastered + summary.learning }}
              style={[styles.coverageTrack, { backgroundColor: j.outline }]}
            >
              <View style={[styles.coverageSegment, { width: `${masteredWidth * 100}%`, backgroundColor: j.accent }]} />
              <View style={[styles.coverageSegment, { width: `${learningWidth * 100}%`, backgroundColor: j.soft }]} />
              <View style={[styles.coverageSegment, { width: `${newWidth * 100}%`, backgroundColor: j.outline }]} />
            </View>
          )}
        </PracticeRow>
      </Card>
    </View>
  );
}

interface PracticeRowProps {
  label: string;
  subtitle?: string;
  onPress: () => void;
  /** The first row has no line above it. */
  first?: boolean;
  children?: ReactNode;
}

function PracticeRow({ label, subtitle, onPress, first, children }: PracticeRowProps) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${label}, ${subtitle}` : label}
      onPress={onPress}
      style={[styles.row, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: j.cardBorder }]}
    >
      <View style={styles.rowText}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.rowLabel, { color: j.ink }]}>
          {label}
        </Text>
        {subtitle ? (
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.rowSub, { color: j.soft }]}>
            {subtitle}
          </Text>
        ) : null}
        {children}
      </View>
      <Icon name="chevron" color={j.soft} size={20} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cardTitle: { fontFamily: 'Fraunces-SemiBold', fontSize: 17, lineHeight: 22 },
  rows: { gap: 8 },
  practice: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 4 },
  practiceTitle: { paddingBottom: 4 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowText: { flex: 1, gap: 2 },
  rowLabel: { fontFamily: 'Inter-SemiBold', fontSize: 16, lineHeight: 22 },
  rowSub: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  coverageTrack: { height: 4, flexDirection: 'row', overflow: 'hidden', borderRadius: 2, marginTop: 6 },
  coverageSegment: { height: 4 },
});
