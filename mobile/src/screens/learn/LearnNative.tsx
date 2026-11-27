import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useActiveLearnerId, useMe } from '../../api/queries';
import { useVocabSummary } from '../../api/vocab';
import { copy } from '../../copy';
import { GrammarHome } from '../../features/grammar/GrammarHome';
import { LessonsSection } from '../../features/lessons/LessonsSection';
import { TodaysPracticeHero } from '../../features/lessons/TodaysPracticeHero';
import { PracticeRows, VocabHeader } from '../../features/practice/PracticeSections';
import { usePracticeSide } from '../../state/practiceSide';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ErrorCard } from '../../ui/ErrorCard';
import { LargeTitle } from '../../ui/LargeTitle';
import { useTabContentInset } from '../../ui/NowPlaying';
import { ProfileButton } from '../../ui/ProfileButton';
import { Segmented } from '../../ui/Segmented';
import { Card } from '../../ui/primitives/Card';

const SIDES = [
  { value: 'words', get label() { return copy.practiceWords; } },
  { value: 'grammar', get label() { return copy.practiceGrammar; } },
] as const;

/** The Learn tab off iOS: today's lesson, then lessons and word practice, or grammar. */
export function LearnNative() {
  const j = useJariya();
  const side = usePracticeSide((s) => s.side);
  const setSide = usePracticeSide((s) => s.setSide);
  const contentInset = useTabContentInset();
  const me = useMe();
  const learnerId = useActiveLearnerId();
  const vocab = useVocabSummary(learnerId);

  // Without /v1/me there is no learner, so every learner query stays idle: show the failure here.
  if (!me.data && me.error) {
    return (
      <LargeTitle title={copy.tabLearn} right={<ProfileButton />} bottomInset={contentInset}>
        <View style={styles.stack}>
          <ErrorCard error={me.error} onRetry={() => void me.refetch()} />
        </View>
      </LargeTitle>
    );
  }

  if (me.data && !learnerId) {
    return (
      <LargeTitle title={copy.tabLearn} right={<ProfileButton />} bottomInset={contentInset}>
        <Card style={styles.empty}>
          <Text style={[styles.caption, { color: j.soft }]}>
            Add a profile in Family to track memorization.
          </Text>
        </Card>
      </LargeTitle>
    );
  }

  return (
    <LargeTitle title={copy.tabLearn} right={<ProfileButton />} bottomInset={contentInset}>
      <View style={styles.stack}>
        <TodaysPracticeHero />
        <View style={styles.switch}>
          <Segmented label={copy.practiceSideLabel} hideLabel options={SIDES} value={side} onChange={setSide} />
        </View>
        {side === 'grammar' ? (
          <View style={styles.grammar}>
            <GrammarHome />
          </View>
        ) : (
          <>
            <LessonsSection />
            <VocabHeader
              summary={vocab.data}
              error={vocab.error}
              onRetry={() => void vocab.refetch()}
              onCustom={() => router.push('/practice/surah')}
              onQuick={() => router.push('/practice/length?mode=meaning')}
            />
            <PracticeRows
              summary={vocab.data}
              dueCount={vocab.data?.due ?? 0}
              onWords={() => router.push('/practice/words')}
              onAudio={() => router.push('/practice/length?mode=audio')}
              onReview={() => router.push('/practice/length?mode=review')}
              onWordsBySurah={() => router.push('/practice/surah')}
              onWordPath={() => router.push('/practice/word-path')}
            />
          </>
        )}
      </View>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16, paddingTop: 8 },
  switch: { paddingHorizontal: 20 },
  grammar: { paddingHorizontal: 20 },
  caption: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  empty: { marginHorizontal: 20, padding: 20 },
});
