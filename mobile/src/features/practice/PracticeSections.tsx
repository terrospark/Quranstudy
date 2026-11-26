import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import type { VocabSummary } from '../../api/vocab';
import { coveragePercent } from '../../api/vocab';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { Icon } from '../../ui/icons';
import { Card } from '../../ui/primitives/Card';
import { Row } from '../../ui/primitives/Row';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Shimmer } from '../../ui/Shimmer';
import { ErrorCard } from '../../ui/ErrorCard';
import { WordsIllustration } from './wordsIllustration';
import { MAX_FONT_SCALE } from '../../theme/type';
import { EmptyState } from '../../ui/EmptyState';
import { router } from 'expo-router';

interface HeaderProps {
  summary: VocabSummary | undefined;
  error: Error | null;
  onRetry: () => void;
  onCustom: () => void;
  onQuick: () => void;
}

/** The vocabulary stat line, linear progress bar, and Custom/Quick practice (spec §6.5). */
export function VocabHeader({ summary, error, onRetry, onCustom, onQuick }: HeaderProps) {
  const j = useJariya();
  return (
    <View style={styles.header}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
        Vocabulary practice
      </Text>
      {summary ? (
        <View style={styles.progressSummary}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.stats, { color: j.soft }]}>
            {copy.vocabStatsLine(summary.mastered, summary.learning, summary.remaining)}
          </Text>
          <View
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={copy.vocabCoverageCaption}
            accessibilityValue={{ min: 0, max: summary.total, now: summary.mastered }}
            style={[styles.progressTrack, { backgroundColor: j.outline }]}
          >
            <View
              style={[
                styles.progressFill,
                {
                  width: `${summary.total > 0 ? Math.min(1, summary.mastered / summary.total) * 100 : 0}%`,
                  backgroundColor: j.accent,
                },
              ]}
            />
          </View>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.coverage, { color: j.ink }]}>
            {`${coveragePercent(summary)} · ${copy.vocabCoverageCaption}`}
          </Text>
        </View>
      ) : error ? (
        <ErrorCard error={error} message={copy.errorPractice} onRetry={onRetry} />
      ) : (
        <View accessible accessibilityLabel="Loading" accessibilityRole="progressbar" style={styles.progressSummary}>
          <Shimmer width="100%" height={4} radius={2} />
        </View>
      )}
      {summary && summary.mastered + summary.learning === 0 ? (
        <EmptyState
          title={copy.practiceEmptyTitle}
          message={copy.practiceEmptyMessage}
          actionLabel={copy.openReader}
          onAction={() => router.push('/read')}
        />
      ) : null}
      <View style={styles.buttons}>
        <View style={styles.buttonSlot}>
          <ActionButton label={copy.customPractice} variant="outline" onPress={onCustom} />
        </View>
        <View style={styles.buttonSlot}>
          <ActionButton label={copy.quickPractice} variant="filled" tone="teal" onPress={onQuick} />
        </View>
      </View>
    </View>
  );
}

interface RowsProps {
  summary: VocabSummary | undefined;
  dueCount: number;
  onWords: () => void;
  onAudio: () => void;
  onReview: () => void;
  onWordsBySurah: () => void;
  onWordPath: () => void;
}

/** The Words card, then Audio questions / Review and strengthen / Words by surah (spec §6.5). */
export function PracticeRows({ summary, dueCount, onWords, onAudio, onReview, onWordsBySurah, onWordPath }: RowsProps) {
  const j = useJariya();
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
      <Card>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={wordsLine ? `${copy.wordsCardTitle}, ${wordsLine}` : copy.wordsCardTitle}
          onPress={onWords}
          style={[styles.wordsRow, { minHeight: 92 }]}
        >
          <WordsIllustration />
          <View style={styles.wordsText}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.wordsTitle, { color: j.ink }]}>
              {copy.wordsCardTitle}
            </Text>
            {wordsLine && (
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.wordsCount, { color: j.soft }]}>
                {wordsLine}
              </Text>
            )}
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
          </View>
          <Icon name="chevron" color={j.ink} size={18} />
        </Pressable>
      </Card>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.sectionLabel, { color: j.soft }]}>
        {copy.practiceSectionLabel}
      </Text>
      <View style={styles.grid}>
        <View style={styles.gridCell}>
          <Card>
            <Row icon="book" label={copy.wordPathTitle} subtitle={copy.wordPathSubtitle} onPress={onWordPath} last />
          </Card>
        </View>
        <View style={styles.gridCell}>
          <Card>
            <Row icon="search" label={copy.wordsBySurah} onPress={onWordsBySurah} last />
          </Card>
        </View>
        <View style={styles.gridCell}>
          <Card>
            <Row icon="mic" label={copy.audioQuestions} onPress={onAudio} last />
          </Card>
        </View>
        <View style={styles.gridCell}>
          <Card>
            <Row
              icon="star"
              label={copy.reviewAndStrengthen}
              subtitle={dueCount > 0 ? copy.dueCount(dueCount) : undefined}
              onPress={onReview}
              last
            />
          </Card>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, gap: 12, alignItems: 'center' },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 20, alignSelf: 'flex-start' },
  progressSummary: { width: '100%', gap: 8, paddingVertical: 4 },
  progressTrack: { height: 4, width: '100%', overflow: 'hidden', borderRadius: 2 },
  progressFill: { height: '100%', borderRadius: 2 },
  stats: { fontFamily: 'Inter-Regular', fontSize: 14 },
  coverage: { fontFamily: 'Inter-Medium', fontSize: 13 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignSelf: 'stretch' },
  buttonSlot: { flexGrow: 1, flexBasis: 132 },
  rows: { paddingHorizontal: 20, gap: 8 },
  wordsRow: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12 },
  wordsText: { flex: 1, gap: 3 },
  wordsTitle: { fontFamily: 'Fraunces-SemiBold', fontSize: 18 },
  wordsCount: { fontFamily: 'Inter-Regular', fontSize: 14, marginTop: 2 },
  coverageTrack: { height: 4, flexDirection: 'row', overflow: 'hidden', borderRadius: 2, marginTop: 4 },
  coverageSegment: { height: 4 },
  sectionLabel: { fontFamily: 'Inter-Medium', fontSize: 12, letterSpacing: 0.6, textTransform: 'uppercase', marginHorizontal: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  gridCell: { flexBasis: '47%', flexGrow: 1 },
});
