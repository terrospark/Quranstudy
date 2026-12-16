import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from '../../navigation/router';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import type { VocabSummary } from '../../api/vocab';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { Icon } from '../../ui/icons';
import { Card } from '../../ui/primitives/Card';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Shimmer } from '../../ui/Shimmer';
import { ErrorCard } from '../../ui/ErrorCard';
import { EmptyState } from '../../ui/EmptyState';

interface HeaderProps {
  summary: VocabSummary | undefined;
  error: Error | null;
  onRetry: () => void;
  onQuick: () => void;
}

/**
 * The top of Words: loading or error state, the empty-state invitation for a new learner, then the
 * Quick practice card with its one main action.
 */
export function VocabHeader({ summary, error, onRetry, onQuick }: HeaderProps) {
  const j = useJariya();
  const allKnown = !!summary && summary.total > 0 && summary.mastered === summary.total;
  return (
    <View style={styles.header}>
      {summary ? null : error ? (
        <ErrorCard error={error} message={copy.errorPractice} onRetry={onRetry} />
      ) : (
        <View accessible accessibilityLabel={copy.grammarLoading} accessibilityRole="progressbar" style={styles.progressSummary}>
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
      <Card style={styles.quick} testID="words-quick">
        <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.cardTitle, { color: j.ink }]}>
          {copy.quickPractice}
        </Text>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.soft }]}>
          {allKnown ? copy.wordsAllKnown : copy.quickPracticeBody}
        </Text>
        <ActionButton label={copy.quickPractice} variant="filled" onPress={onQuick} />
      </Card>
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

/** One card titled Practice with every way to practise, one row each (Words board). */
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
      <Card style={styles.practice}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.cardTitle, styles.practiceTitle, { color: j.ink }]}>
          {copy.practiceSectionLabel}
        </Text>
        <PracticeRow first label={copy.wordPathTitle} subtitle={copy.wordPathSubtitle} onPress={onWordPath} />
        <PracticeRow label={copy.wordsBySurah} subtitle={copy.wordsBySurahIntro} onPress={onWordsBySurah} />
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
  header: { gap: 12 },
  quick: { padding: 16, gap: 12 },
  cardTitle: { fontFamily: 'Fraunces-SemiBold', fontSize: 17, lineHeight: 22 },
  body: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 22 },
  progressSummary: { width: '100%', gap: 8, paddingVertical: 4 },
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
