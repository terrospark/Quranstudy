import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useActiveLearnerId } from '../../src/api/queries';
import { useSarfForge, useTeacherFeed } from '../../src/api/teacher';
import { copy } from '../../src/copy';
import { SarfForge } from '../../src/features/teacher/SarfForge';
import { useJariya } from '../../src/theme/theme';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';

export default function SarfForgeRoute() {
  const j = useJariya();
  const { root } = useLocalSearchParams<{ root?: string }>();
  const learnerId = useActiveLearnerId();
  const feed = useTeacherFeed(learnerId);
  const sarf = useSarfForge(learnerId, root ?? feed.data?.spotlightRoot ?? null);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: j.bg }} contentContainerStyle={styles.content}>
      <View style={styles.topBar}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.back()}
          style={styles.backBtn}
        >
          <Text style={{ color: j.soft }}>{copy.cancel}</Text>
        </Pressable>
      </View>
      {sarf.data ? (
        <SarfForge
          data={sarf.data}
          terminologyMode={feed.data?.terminologyMode ?? 'progressive'}
        />
      ) : (
        <Text style={{ color: j.soft }}>{copy.teacherSarfForge}</Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 16 },
  topBar: { flexDirection: 'row', justifyContent: 'flex-start' },
  backBtn: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
});
