import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { VocabSummary } from '../../api/vocab';
import { coveragePercent } from '../../api/vocab';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { Icon } from '../../ui/icons';
import { ArcGauge } from '../../ui/sand/ArcGauge';
import { Card } from '../../ui/sand/Card';
import { Row } from '../../ui/sand/Row';
import { SandButton } from '../../ui/sand/SandButton';
import { Shimmer } from '../../ui/Shimmer';
import { ErrorCard } from '../../ui/ErrorCard';
import { WordsIllustration } from './wordsIllustration';

interface HeaderProps {
  summary: VocabSummary | undefined;
  error: Error | null;
  onRetry: () => void;
  onCustom: () => void;
  onQuick: () => void;
}

/** The gauge, the mastered/learning/remaining line, and Custom/Quick practice (spec §6.5). */
export function VocabHeader({ summary, error, onRetry, onCustom, onQuick }: HeaderProps) {
  const j = useJariya();
  return (
    <View style={styles.header}>
      <Text maxFontSizeMultiplier={1.3} style={[styles.title, { color: j.ink }]}>
        Vocabulary practice
      </Text>
      {summary ? (
        <View style={styles.gaugeWrap}>
          <ArcGauge
            value={summary.total > 0 ? summary.mastered / summary.total : 0}
            centerTitle={coveragePercent(summary)}
            centerCaption={copy.vocabCoverageCaption}
          />
        </View>
      ) : error ? (
        <ErrorCard error={error} onRetry={onRetry} />
      ) : (
        <View accessible accessibilityLabel="Loading" accessibilityRole="progressbar" style={styles.gaugeWrap}>
          <Shimmer width={220} height={220} radius={110} />
        </View>
      )}
      {summary && (
        <Text
          maxFontSizeMultiplier={1.3}
          style={[styles.stats, { color: j.soft }]}
        >
          {copy.vocabStatsLine(summary.mastered, summary.learning, summary.remaining)}
        </Text>
      )}
      <View style={styles.buttons}>
        <View style={styles.buttonSlot}>
          <SandButton label={copy.customPractice} variant="outline" onPress={onCustom} />
        </View>
        <View style={styles.buttonSlot}>
          <SandButton label={copy.quickPractice} variant="filled" tone="teal" onPress={onQuick} />
        </View>
      </View>
    </View>
  );
}

interface RowsProps {
  wordsTotal: number | undefined;
  dueCount: number;
  onWords: () => void;
  onAudio: () => void;
  onReview: () => void;
  onWordsBySurah: () => void;
}

/** The Words card, then Audio questions / Review and strengthen / Words by surah (spec §6.5). */
export function PracticeRows({ wordsTotal, dueCount, onWords, onAudio, onReview, onWordsBySurah }: RowsProps) {
  const j = useJariya();
  return (
    <View style={styles.rows}>
      <Card>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={wordsTotal !== undefined ? `${copy.wordsCardTitle}, ${copy.wordsCount(wordsTotal)}` : copy.wordsCardTitle}
          onPress={onWords}
          style={styles.wordsRow}
        >
          <WordsIllustration />
          <View style={styles.wordsText}>
            <Text maxFontSizeMultiplier={1.3} style={[styles.wordsTitle, { color: j.ink }]}>
              {copy.wordsCardTitle}
            </Text>
            {wordsTotal !== undefined && (
              <Text maxFontSizeMultiplier={1.3} style={[styles.wordsCount, { color: j.soft }]}>
                {copy.wordsCount(wordsTotal)}
              </Text>
            )}
          </View>
          <Icon name="chevron" color={j.gold} size={18} />
        </Pressable>
      </Card>
      <Text maxFontSizeMultiplier={1.3} style={[styles.sectionLabel, { color: j.soft }]}>
        {copy.practiceSectionLabel}
      </Text>
      <Card>
        <Row icon="mic" label={copy.audioQuestions} onPress={onAudio} />
        <Row
          icon="star"
          label={copy.reviewAndStrengthen}
          subtitle={dueCount > 0 ? copy.dueCount(dueCount) : undefined}
          onPress={onReview}
        />
        <Row icon="search" label={copy.wordsBySurah} onPress={onWordsBySurah} last />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, gap: 12, alignItems: 'center' },
  title: { fontFamily: 'Sora-SemiBold', fontSize: 20, alignSelf: 'flex-start' },
  gaugeWrap: { alignItems: 'center', paddingVertical: 4 },
  stats: { fontFamily: 'Inter-Regular', fontSize: 14 },
  buttons: { flexDirection: 'row', gap: 12, alignSelf: 'stretch' },
  buttonSlot: { flex: 1 },
  rows: { paddingHorizontal: 20, gap: 8 },
  wordsRow: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12 },
  wordsText: { flex: 1 },
  wordsTitle: { fontFamily: 'Sora-SemiBold', fontSize: 17 },
  wordsCount: { fontFamily: 'Inter-Regular', fontSize: 14, marginTop: 2 },
  sectionLabel: { fontFamily: 'Inter-Medium', fontSize: 13, letterSpacing: 0.4, textTransform: 'uppercase', marginHorizontal: 4 },
});
