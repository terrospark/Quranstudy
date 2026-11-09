import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useActiveLearnerId, useMe } from '../../src/api/queries';
import { usePlayer } from '../../src/audio/player';
import { MemberCard } from '../../src/features/family/MemberCard';
import { haptics } from '../../src/haptics';
import { useLearner } from '../../src/state/learner';
import { useJariya } from '../../src/theme/theme';
import { ErrorCard } from '../../src/ui/ErrorCard';
import { Glass } from '../../src/ui/Glass';
import { LargeTitle } from '../../src/ui/LargeTitle';
import { useNowPlayingInset } from '../../src/ui/NowPlaying';
import { ProfileButton } from '../../src/ui/ProfileButton';
import { ShimmerList } from '../../src/ui/Shimmer';

export default function Family() {
  const j = useJariya();
  const nowPlayingInset = useNowPlayingInset();
  const me = useMe();
  const activeId = useActiveLearnerId();
  const setLearner = useLearner((s) => s.setLearner);

  const choose = (id: string) => {
    if (id === activeId) return;
    void haptics.select();
    // Playback must not cross profiles, paused or not (the mini player would still show it).
    const player = usePlayer.getState();
    if (player.chapter !== null || player.playing) player.stop();
    setLearner(id);
  };

  return (
    <LargeTitle title="Family" right={<ProfileButton />} bottomInset={110 + nowPlayingInset}>
      <View style={styles.stack}>
        {!me.data && me.error ? (
          <ErrorCard error={me.error} onRetry={() => void me.refetch()} />
        ) : !me.data ? (
          <View accessible accessibilityLabel="Loading" accessibilityRole="progressbar" style={styles.pad}>
            <ShimmerList rows={2} rowHeight={92} />
          </View>
        ) : (
          me.data.learners.map((l) => (
            <MemberCard
              key={l.id}
              learner={l}
              active={l.id === activeId}
              onChoose={() => choose(l.id)}
              onOpen={() => router.push(`/family/${l.id}`)}
            />
          ))
        )}
        {me.data && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add a child"
            onPress={() => router.push('/family/add')}
            style={[styles.add, { backgroundColor: j.buttonFill }]}
          >
            <Text style={[styles.addText, { color: j.buttonInk }]}>Add a child</Text>
          </Pressable>
        )}
        <Glass style={styles.soon}>
          <Text style={[styles.soonTitle, { color: j.ink }]}>Learn to read</Text>
          <Text style={[styles.soonText, { color: j.soft }]}>Coming in the next update</Text>
        </Glass>
      </View>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14, paddingTop: 8 },
  pad: { paddingHorizontal: 20 },
  add: {
    marginHorizontal: 20,
    minHeight: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  soon: { marginHorizontal: 20, padding: 20, gap: 4 },
  soonTitle: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  soonText: { fontFamily: 'Inter-Regular', fontSize: 15 },
});
