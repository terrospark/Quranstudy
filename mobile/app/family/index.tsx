import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { useActiveLearnerId, useMe } from '../../src/api/queries';
import { usePlayer } from '../../src/audio/player';
import { MemberCard } from '../../src/features/family/MemberCard';
import { inMvp } from '../../src/features/mvp';
import { haptics } from '../../src/haptics';
import { useLearner } from '../../src/state/learner';
import { useJariya } from '../../src/theme/theme';
import { ErrorCard } from '../../src/ui/ErrorCard';
import { Glass } from '../../src/ui/Glass';
import { LargeTitle } from '../../src/ui/LargeTitle';
import { ShimmerList } from '../../src/ui/Shimmer';

// A stack screen above the tabs, opened from Settings.
const leave = () => (router.canGoBack() ? router.back() : router.replace('/settings'));

export default function Family() {
  const j = useJariya();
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
    <LargeTitle
      title="Family"
      top={
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={leave} style={styles.back}>
          <Text style={[styles.backText, { color: j.accent }]}>‹ Back</Text>
        </Pressable>
      }
    >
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
        {/* Family setup is left out of the MVP; an account that already has a child keeps it. */}
        {me.data && (inMvp('family') || me.data.learners.length === 0 || me.data.learners.some((l) => l.kind === 'child')) && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add family profile"
            onPress={() => router.push('/family/add')}
            style={[styles.add, { backgroundColor: j.buttonFill }]}
          >
            <Text style={[styles.addText, { color: j.buttonInk }]}>Add family profile</Text>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quranic Arabic Lessons"
          onPress={() => router.push('/practice/lesson?id=stage1-lesson-1')}
        >
          <Glass style={[styles.soon, { borderColor: j.goldBadge, borderWidth: 1 }]}>
            <Text style={[styles.soonTitle, { color: j.ink }]}>Quranic Arabic Lessons</Text>
            <Text style={[styles.soonText, { color: j.soft }]}>
              Learn core roots, particles, and grammar inside real ayahs ›
            </Text>
          </Glass>
        </Pressable>
      </View>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  backText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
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
