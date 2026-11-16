import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../../src/ui/AccessibleText';
import { useActiveLearnerId, useChapters, useJuzs, useMe } from '../../../src/api/queries';
import { SurahGrid, juzFor } from '../../../src/features/memorize/SurahGrid';
import { useJariya } from '../../../src/theme/theme';
import { ErrorCard } from '../../../src/ui/ErrorCard';
import { LargeTitle } from '../../../src/ui/LargeTitle';
import { Shimmer } from '../../../src/ui/Shimmer';

const isSurah = (n: number) => Number.isInteger(n) && n >= 1 && n <= 114;

export default function SurahPage() {
  const j = useJariya();
  const { id } = useLocalSearchParams<{ id: string }>();
  const chapterId = Number(id);
  const valid = isSurah(chapterId);
  const me = useMe();
  const learnerId = useActiveLearnerId();
  const chapters = useChapters();
  const juzs = useJuzs();

  useEffect(() => {
    if (!valid) router.replace('/memorize');
  }, [valid]);
  if (!valid) return null;

  const chapter = chapters.data?.find((c) => c.id === chapterId);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/memorize'));

  let body;
  // Without /v1/me there is no learner and the grid's query stays idle: show the failure instead.
  if (learnerId === null && !me.data && me.error) {
    body = <ErrorCard error={me.error} onRetry={() => void me.refetch()} />;
  } else if (chapters.error) body = <ErrorCard error={chapters.error} onRetry={() => void chapters.refetch()} />;
  else if (juzs.error) body = <ErrorCard error={juzs.error} onRetry={() => void juzs.refetch()} />;
  else if (!chapter || !juzs.data) {
    body = (
      <View accessible accessibilityLabel="Loading" accessibilityRole="progressbar" style={styles.pad}>
        <Shimmer width="100%" height={240} radius={14} />
      </View>
    );
  } else {
    const list = juzs.data;
    body = (
      <SurahGrid
        learnerId={learnerId}
        chapter={chapterId}
        versesCount={chapter.versesCount}
        juzOf={(verse) => juzFor(list, chapterId, verse)}
      />
    );
  }

  return (
    <LargeTitle
      title={chapter?.nameSimple ?? `Surah ${chapterId}`}
      right={
        <Pressable accessibilityRole="button" onPress={back} style={styles.done}>
          <Text style={[styles.doneText, { color: j.accent }]}>Done</Text>
        </Pressable>
      }
    >
      <View style={styles.stack}>
        <Text style={[styles.caption, styles.pad, { color: j.soft }]}>
          Tap an ayah to change it: New → Learning → Memorized
        </Text>
        {body}
      </View>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16 },
  pad: { paddingHorizontal: 20 },
  caption: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  done: { minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' },
  doneText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
});
