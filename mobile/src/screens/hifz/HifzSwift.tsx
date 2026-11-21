import { router } from 'expo-router';
import { RNHostView, VStack, Text } from '@expo/ui/swift-ui';
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { SwiftButton, SwiftCard, SwiftError, SwiftScreen, ProfileToolbarButton, swiftFont } from '../../ui/swift';
import { KhatmGrid } from '../../features/memorize/KhatmGrid';
import { WeeklyReviewChart } from '../../features/memorize/WeeklyReviewChart';
import { MemorizedSurahList } from '../../features/memorize/MemorizedSurahList';
import { chapterForPage, useHifzData } from '../../features/memorize/useHifzData';

/** The Hifz screen as SwiftUI: due review button, Khatm grid, weekly chart, and memorized surahs. */
export function HifzSwift() {
  const j = useJariya();
  const {
    me,
    learnerId,
    chapters,
    dueCount,
    memorizedPages,
    readPages,
    weeklyReviews,
    memorizedSurahs,
    refetch,
  } = useHifzData();

  const trailing = <ProfileToolbarButton />;

  const onSelectPage = (page: number) => {
    void haptics.select();
    const ch = chapterForPage(page, chapters.data ?? []);
    router.push(`/reader/${ch}?page=${page}` as never);
  };

  const onSelectSurah = (chId: number) => {
    void haptics.select();
    router.push(`/memorize/surah/${chId}` as never);
  };

  if (!me.data && me.error) {
    return (
      <SwiftScreen title="Hifz" column="narrow" trailing={trailing} onRefresh={refetch} testID="hifz-swift">
        <SwiftError error={me.error} onRetry={() => void me.refetch()} />
      </SwiftScreen>
    );
  }
  if (me.data && !learnerId) {
    return (
      <SwiftScreen title="Hifz" column="narrow" trailing={trailing} onRefresh={refetch} testID="hifz-swift">
        <SwiftCard>
          <Text modifiers={[swiftFont('ui', 15), foregroundStyle(j.soft)]}>
            Add a profile in Family to track memorization.
          </Text>
        </SwiftCard>
      </SwiftScreen>
    );
  }

  return (
    <SwiftScreen title="Hifz" column="narrow" trailing={trailing} onRefresh={refetch} testID="hifz-swift">
      {dueCount > 0 ? (
        <SwiftButton
          label={`Start review (${dueCount} due)`}
          variant="filled"
          onPress={() => router.push('/review')}
        />
      ) : (
        <SwiftCard>
          <VStack alignment="leading" spacing={4}>
            <Text modifiers={[swiftFont('uiSemiBold', 15), foregroundStyle(j.ink)]}>All caught up</Text>
            <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>No ayahs due for review today</Text>
          </VStack>
        </SwiftCard>
      )}

      <RNHostView matchContents>
        <View style={{ width: '100%' }}>
          <KhatmGrid
            memorizedPages={memorizedPages}
            readPages={readPages}
            onSelectPage={onSelectPage}
          />
        </View>
      </RNHostView>

      <RNHostView matchContents>
        <View style={{ width: '100%' }}>
          <WeeklyReviewChart days={weeklyReviews} />
        </View>
      </RNHostView>

      <RNHostView matchContents>
        <View style={{ width: '100%' }}>
          <MemorizedSurahList
            items={memorizedSurahs}
            onSelectSurah={onSelectSurah}
          />
        </View>
      </RNHostView>
    </SwiftScreen>
  );
}
