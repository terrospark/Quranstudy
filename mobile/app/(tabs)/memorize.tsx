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
import { useNowPlayingInset } from '../../src/ui/NowPlaying';
import { ProfileButton } from '../../src/ui/ProfileButton';

export default function Memorize() {
  const j = useJariya();
  const nowPlayingInset = useNowPlayingInset();
  const me = useMe();
  const learnerId = useActiveLearnerId();
  // The sky only draws from these; their failures show in SummaryChips, and stars stay tappable.
  const summary = useHifzSummary(learnerId);
  const chapters = useChapters();

  // Without /v1/me there is no learner, so every learner query stays idle: show the failure here.
  if (!me.data && me.error) {
    return (
      <LargeTitle title="Memorize" right={<ProfileButton />} bottomInset={110 + nowPlayingInset}>
        <View style={styles.stack}>
          <ErrorCard error={me.error} onRetry={() => void me.refetch()} />
        </View>
      </LargeTitle>
    );
  }

  if (me.data && !learnerId) {
    return (
      <LargeTitle title="Memorize" right={<ProfileButton />} bottomInset={110 + nowPlayingInset}>
        <Glass style={styles.empty}>
          <Text style={[styles.caption, { color: j.soft }]}>
            Add a profile in Family to track memorization.
          </Text>
        </Glass>
      </LargeTitle>
    );
  }

  return (
    <LargeTitle title="Memorize" right={<ProfileButton />} bottomInset={110 + nowPlayingInset}>
      <View style={styles.stack}>
        <SummaryChips learnerId={learnerId} />
        <TargetCard learnerId={learnerId} />
        <View style={styles.sky}>
          <Text style={[styles.caption, { color: j.soft }]}>
            Each star is a surah. Memorized surahs shine brightest.
          </Text>
          <QuranSky
            summary={summary.data}
            chapters={chapters.data}
            onSelect={(n) => {
              void haptics.select();
              router.push(`/memorize/surah/${n}`);
            }}
          />
        </View>
        <ReviewButton learnerId={learnerId} />
      </View>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16, paddingTop: 8 },
  sky: { paddingHorizontal: 20, gap: 8 },
  caption: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  empty: { marginHorizontal: 20, padding: 20 },
});
