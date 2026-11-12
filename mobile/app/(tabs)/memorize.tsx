import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useActiveLearnerId, useChapters, useHifzSummary, useMe } from '../../src/api/queries';
import { QuranSky } from '../../src/features/memorize/QuranSky';
import { ReviewButton, SummaryChips } from '../../src/features/memorize/SummaryChips';
import { TargetCard } from '../../src/features/memorize/TargetCard';
import { haptics } from '../../src/haptics';
import { useJariya } from '../../src/theme/theme';
import { ErrorCard } from '../../src/ui/ErrorCard';
import { Glass } from '../../src/ui/Glass';
import { LargeTitle } from '../../src/ui/LargeTitle';
import { useTabContentInset } from '../../src/ui/NowPlaying';
import { ProfileButton } from '../../src/ui/ProfileButton';
import { useFirstFocus } from '../../src/ui/useFirstFocus';
import { PracticeSwift } from '../../src/screens/practice/PracticeSwift';
import { swiftUIScreens } from '../../src/ui/swift/available';

/** SwiftUI on iOS (spec §4.6); the React Native screen everywhere else. */
export default function Memorize() {
  return swiftUIScreens() ? <PracticeSwift /> : <MemorizeNative />;
}

export function MemorizeNative() {
  const j = useJariya();
  const contentInset = useTabContentInset();
  // The 114 stars mount when the tab is first seen, not at launch.
  const ready = useFirstFocus();
  const me = useMe();
  const learnerId = useActiveLearnerId();
  // The sky only draws from these; their failures show in SummaryChips, and stars stay tappable.
  const summary = useHifzSummary(learnerId);
  const chapters = useChapters();

  // Without /v1/me there is no learner, so every learner query stays idle: show the failure here.
  if (!me.data && me.error) {
    return (
      <LargeTitle title="Memorize" right={<ProfileButton />} bottomInset={contentInset}>
        <View style={styles.stack}>
          <ErrorCard error={me.error} onRetry={() => void me.refetch()} />
        </View>
      </LargeTitle>
    );
  }

  if (me.data && !learnerId) {
    return (
      <LargeTitle title="Memorize" right={<ProfileButton />} bottomInset={contentInset}>
        <Glass style={styles.empty}>
          <Text style={[styles.caption, { color: j.soft }]}>
            Add a profile in Family to track memorization.
          </Text>
        </Glass>
      </LargeTitle>
    );
  }

  return (
    <LargeTitle title="Memorize" right={<ProfileButton />} bottomInset={contentInset}>
      <View style={styles.stack}>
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
      </View>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16, paddingTop: 8 },
  sky: { paddingHorizontal: 20, gap: 8 },
  pendingSky: { width: '100%', aspectRatio: 1 },
  caption: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  empty: { marginHorizontal: 20, padding: 20 },
});
