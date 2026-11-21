import { router } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { type } from '../../theme/type';
import { ErrorCard } from '../../ui/ErrorCard';
import { LargeTitle } from '../../ui/LargeTitle';
import { useTabContentInset } from '../../ui/NowPlaying';
import { ProfileButton } from '../../ui/ProfileButton';
import { Card } from '../../ui/primitives/Card';
import { KhatmGrid } from './KhatmGrid';
import { WeeklyReviewChart } from './WeeklyReviewChart';
import { MemorizedSurahList } from './MemorizedSurahList';
import { chapterForPage, useHifzData } from './useHifzData';

export function HifzNative() {
  const j = useJariya();
  const contentInset = useTabContentInset();
  const {
    me,
    learnerId,
    chapters,
    due,
    dueCount,
    memorizedPages,
    readPages,
    weeklyReviews,
    memorizedSurahs,
    refetch,
  } = useHifzData();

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
      <LargeTitle title="Hifz" right={<ProfileButton />} bottomInset={contentInset}>
        <View style={styles.stack}>
          <ErrorCard error={me.error} onRetry={() => void me.refetch()} />
        </View>
      </LargeTitle>
    );
  }

  if (me.data && !learnerId) {
    return (
      <LargeTitle title="Hifz" right={<ProfileButton />} bottomInset={contentInset}>
        <Card style={styles.empty}>
          <Text style={[styles.caption, { color: j.soft }]}>
            Add a profile in Family to track memorization.
          </Text>
        </Card>
      </LargeTitle>
    );
  }

  return (
    <LargeTitle title="Hifz" right={<ProfileButton />} bottomInset={contentInset}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: contentInset + 32 }]}
        refreshControl={<RefreshControl refreshing={due.isRefetching} onRefresh={refetch} tintColor={j.madinah} />}
      >
        <View style={styles.stack}>
          {/* Due Review Queue Callout */}
          <View testID="due-review-banner" style={styles.reviewBanner}>
            {dueCount > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Start review, ${dueCount} ayahs due`}
                onPress={() => router.push('/review')}
                style={({ pressed }) => [
                  styles.reviewButton,
                  { backgroundColor: j.buttonFill, opacity: pressed ? 0.88 : 1 },
                ]}
              >
                <Text style={[styles.reviewButtonText, { color: j.buttonInk }]}>
                  {`Start review (${dueCount} due)`}
                </Text>
              </Pressable>
            ) : (
              <View style={[styles.allCaughtUp, { borderColor: j.hairline }]}>
                <Text style={[styles.allCaughtUpTitle, { color: j.ink }]}>All caught up</Text>
                <Text style={[styles.allCaughtUpSub, { color: j.soft }]}>No ayahs due for review today</Text>
              </View>
            )}
          </View>

          <View style={[styles.divider, { backgroundColor: j.hairline }]} />

          {/* Khatm Grid (604 pages, 30 Juz columns) */}
          <KhatmGrid
            memorizedPages={memorizedPages}
            readPages={readPages}
            onSelectPage={onSelectPage}
          />

          <View style={[styles.divider, { backgroundColor: j.hairline }]} />

          {/* Weekly Review Chart */}
          <WeeklyReviewChart days={weeklyReviews} />

          <View style={[styles.divider, { backgroundColor: j.hairline }]} />

          {/* Memorized Surahs List */}
          <MemorizedSurahList
            items={memorizedSurahs}
            onSelectSurah={onSelectSurah}
          />
        </View>
      </ScrollView>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  stack: {
    gap: 16,
  },
  reviewBanner: {
    paddingVertical: 4,
  },
  reviewButton: {
    minHeight: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  reviewButtonText: {
    fontFamily: type.uiSemiBold,
    fontSize: 16,
  },
  allCaughtUp: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    gap: 2,
  },
  allCaughtUpTitle: {
    fontFamily: type.uiSemiBold,
    fontSize: 15,
  },
  allCaughtUpSub: {
    fontFamily: type.ui,
    fontSize: 13,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
  },
  empty: {
    padding: 24,
    alignItems: 'center',
  },
  caption: {
    fontFamily: type.ui,
    fontSize: 15,
    textAlign: 'center',
  },
});
