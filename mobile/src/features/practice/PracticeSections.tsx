import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import type { VocabSummary } from '../../api/vocab';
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
import { spacedRoot } from './heroWord';
import type { HeroWord } from './useHeroWord';

interface HeaderProps {
  summary: VocabSummary | undefined;
  error: Error | null;
  onRetry: () => void;
  onQuick: () => void;
  /** Review the due words; the hero's main action when any are due. */
  onReview?: () => void;
  /** The word the hero leads with; null or absent shows the plain quick-practice hero. */
  hero?: HeroWord | null;
}

/**
 * The Words hero: one word to work on now (due for review, else a frequent new one) with its root,
 * and one main action. Choosing a surah lives in the Words by surah row below.
 */
export function VocabHeader({ summary, error, onRetry, onQuick, onReview, hero }: HeaderProps) {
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
      <WordHero summary={summary} hero={hero ?? null} onQuick={onQuick} onReview={onReview} />
    </View>
  );
}

/**
 * The Words hero: one real word set large, its root letters spaced beneath it, what it means and why
 * it is here (due today, or a frequent word to learn), and one main action: review the due words,
 * else quick practice. With no word to show it falls back to the quick-practice line.
 */
function WordHero({ summary, hero, onQuick, onReview }: { summary: VocabSummary | undefined; hero: HeroWord | null; onQuick: () => void; onReview?: () => void }) {
  const j = useJariya();
  const due = summary?.due ?? 0;
  const review = due > 0 && onReview;
  const allKnown = !!summary && summary.total > 0 && summary.mastered === summary.total;
  const why = due > 0 ? copy.wordsHeroDue(due) : copy.wordsHeroNew;
  return (
    <Card style={styles.hero} testID="words-hero">
      {hero ? (
        <View accessible accessibilityLabel={[hero.lemma, hero.root ? copy.wordsHeroRoot(hero.root) : null, hero.gloss, why].filter(Boolean).join(', ')} style={styles.heroWord}>
          <Text testID="words-hero-lemma" accessibilityLanguage="ar" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.heroArabic, { color: j.ink }]}>
            {hero.lemma}
          </Text>
          {hero.root ? (
            <Text testID="words-hero-root" accessibilityLanguage="ar" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.heroRoot, { color: j.goldText }]}>
              {spacedRoot(hero.root)}
            </Text>
          ) : null}
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.heroGloss, { color: j.ink }]}>
            {hero.gloss}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.heroBody, { color: j.soft }]}>
            {why}
          </Text>
        </View>
      ) : (
        <Text style={[styles.heroBody, { color: j.soft }]}>{allKnown ? copy.wordsAllKnown : copy.quickPracticeBody}</Text>
      )}
      <View style={styles.buttons}>
        <View style={styles.buttonSlot}>
          {review ? (
            <ActionButton label={copy.wordsReviewN(due)} variant="filled" onPress={onReview} />
          ) : (
            <ActionButton label={copy.quickPractice} variant="filled" onPress={onQuick} />
          )}
        </View>
      </View>
    </Card>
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
  hero: { alignSelf: 'stretch', padding: 18, gap: 12 },
  heroBody: { fontFamily: 'Inter-Medium', fontSize: 15, lineHeight: 22 },
  heroWord: { alignItems: 'center', gap: 6, paddingVertical: 8 },
  heroArabic: { fontFamily: 'AmiriQuran-Regular', fontSize: 52, lineHeight: 92, textAlign: 'center' },
  heroRoot: { fontFamily: 'AmiriQuran-Regular', fontSize: 20, lineHeight: 36, letterSpacing: 6, textAlign: 'center' },
  heroGloss: { fontFamily: 'Fraunces-SemiBold', fontSize: 20, lineHeight: 26, textAlign: 'center' },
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
  sectionLabel: { fontFamily: 'Inter-Medium', fontSize: 13, marginHorizontal: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  gridCell: { flexBasis: '47%', flexGrow: 1 },
});
