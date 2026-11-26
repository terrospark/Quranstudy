import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { useActiveLearnerId, useChapters, useHifzSummary, useMe } from '../../src/api/queries';
import { useVocabSummary } from '../../src/api/vocab';
import { LessonsSection } from '../../src/features/lessons/LessonsSection';
import { TodaysPracticeHero } from '../../src/features/lessons/TodaysPracticeHero';
import { copy } from '../../src/copy';
import { QuranSky } from '../../src/features/memorize/QuranSky';
import { GrammarHome } from '../../src/features/grammar/GrammarHome';
import { PracticeRows, VocabHeader } from '../../src/features/practice/PracticeSections';
import { ReviewButton, SummaryChips } from '../../src/features/memorize/SummaryChips';
import { TargetCard } from '../../src/features/memorize/TargetCard';
import { haptics } from '../../src/haptics';
import { useJariya } from '../../src/theme/theme';
import { ErrorCard } from '../../src/ui/ErrorCard';
import { LargeTitle } from '../../src/ui/LargeTitle';
import { useTabContentInset } from '../../src/ui/NowPlaying';
import { ProfileButton } from '../../src/ui/ProfileButton';
import { useFirstFocus } from '../../src/ui/useFirstFocus';
import { Card } from '../../src/ui/primitives/Card';
import { PracticeSwift } from '../../src/screens/practice/PracticeSwift';
import { GuestPractice } from '../../src/features/guest/GuestTabs';
import { useIsGuest } from '../../src/state/auth';
import { usePracticeSide } from '../../src/state/practiceSide';
import { Segmented } from '../../src/ui/Segmented';
import { swiftUIScreens } from '../../src/ui/swift/available';

/** SwiftUI on iOS (spec §4.6); the React Native screen everywhere else. */
export default function Memorize() {
  const guest = useIsGuest();
  if (guest) return <GuestPractice />;
  return swiftUIScreens() ? <PracticeSwift /> : <MemorizeNative />;
}

const SIDES = [
  { value: 'words', get label() { return copy.practiceWords; } },
  { value: 'grammar', get label() { return copy.practiceGrammar; } },
] as const;

export function MemorizeNative() {
  const j = useJariya();
  const side = usePracticeSide((s) => s.side);
  const setSide = usePracticeSide((s) => s.setSide);
  const contentInset = useTabContentInset();
  // The 114 stars mount when the tab is first seen, not at launch.
  const ready = useFirstFocus();
  const me = useMe();
  const learnerId = useActiveLearnerId();
  // The sky only draws from these; their failures show in SummaryChips, and stars stay tappable.
  const summary = useHifzSummary(learnerId);
  const chapters = useChapters();
  const vocab = useVocabSummary(learnerId);

  // Without /v1/me there is no learner, so every learner query stays idle: show the failure here.
  if (!me.data && me.error) {
    return (
      <LargeTitle title="Practice" right={<ProfileButton />} bottomInset={contentInset}>
        <View style={styles.stack}>
          <ErrorCard error={me.error} onRetry={() => void me.refetch()} />
        </View>
      </LargeTitle>
    );
  }

  if (me.data && !learnerId) {
    return (
      <LargeTitle title="Practice" right={<ProfileButton />} bottomInset={contentInset}>
        <Card style={styles.empty}>
          <Text style={[styles.caption, { color: j.soft }]}>
            Add a profile in Family to track memorization.
          </Text>
        </Card>
      </LargeTitle>
    );
  }

  return (
    <LargeTitle title="Practice" right={<ProfileButton />} bottomInset={contentInset}>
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
            <Text style={[styles.sectionLabel, { color: j.soft }]}>{copy.memorizeSectionLabel}</Text>
            <SummaryChips learnerId={learnerId} />
            <TargetCard learnerId={learnerId} />
            <View style={styles.sky}>
              <Text style={[styles.caption, { color: j.soft }]}>
                Each star is a surah. Memorized surahs shine brightest.
              </Text>
              {ready ? (
                <QuranSky
                  summary={summary.data}
                  chapters={chapters.data}
                  onSelect={(n) => {
                    void haptics.select();
                    router.push(`/memorize/surah/${n}`);
                  }}
                />
              ) : (
                <View style={styles.pendingSky} />
              )}
            </View>
            <ReviewButton learnerId={learnerId} />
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
  sectionLabel: { fontFamily: 'Inter-Medium', fontSize: 13, letterSpacing: 0.4, textTransform: 'uppercase', marginHorizontal: 20 },
  sky: { paddingHorizontal: 20, gap: 8 },
  pendingSky: { width: '100%', aspectRatio: 1 },
  caption: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  empty: { marginHorizontal: 20, padding: 20 },
});
