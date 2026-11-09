import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useActiveLearnerId, useHifzSummary, useMe, useReflection, useWird } from '../../src/api/queries';
import { MemorizeCard } from '../../src/features/today/MemorizeCard';
import { ReflectionCard } from '../../src/features/today/ReflectionCard';
import { Sky } from '../../src/features/today/Sky';
import { StreakCard } from '../../src/features/today/StreakCard';
import { TodayHeader } from '../../src/features/today/TodayHeader';
import { WirdCard } from '../../src/features/today/WirdCard';
import { dayBand } from '../../src/theme/palettes';
import { useJariya } from '../../src/theme/theme';
import { LargeTitle } from '../../src/ui/LargeTitle';
import { useNowPlayingInset } from '../../src/ui/NowPlaying';
import { ProfileButton } from '../../src/ui/ProfileButton';
import { rippleRefreshControl } from '../../src/ui/ripple/RippleRefresh';

export default function Today() {
  const j = useJariya();
  const nowPlayingInset = useNowPlayingInset();
  const band = dayBand(new Date());
  const me = useMe();
  const learnerId = useActiveLearnerId();
  const wird = useWird(learnerId);
  const summary = useHifzSummary(learnerId);
  const reflection = useReflection();
  const [refreshing, setRefreshing] = useState(false);
  const name = me.data?.learners.find((l) => l.id === learnerId)?.displayName ?? null;

  const refresh = async () => {
    setRefreshing(true);
    try {
      // refetch ignores `enabled`, so never ask for a learner's data without one.
      await Promise.all(
        learnerId
          ? [wird.refetch(), summary.refetch(), reflection.refetch()]
          : [me.refetch(), reflection.refetch()],
      );
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <LargeTitle
      title="Today"
      header={<TodayHeader band={band} name={name} />}
      background={<Sky band={band} />}
      right={<ProfileButton />}
      bottomInset={110 + nowPlayingInset}
      refreshing={refreshing}
      refreshControl={rippleRefreshControl(j, refresh, refreshing)}
    >
      <View style={styles.cards}>
        <WirdCard />
        <StreakCard />
        <MemorizeCard />
        <ReflectionCard />
      </View>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  cards: { gap: 16, paddingTop: 8 },
});
