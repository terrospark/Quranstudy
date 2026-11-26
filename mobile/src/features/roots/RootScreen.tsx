import { router } from 'expo-router';
import { useMemo, useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isRootsUnavailable, useRoot } from '../../api/roots';
import { ApiError } from '../../api/errors';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Glass } from '../../ui/Glass';
import { Shimmer } from '../../ui/Shimmer';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { RootFormCard } from './RootFormCard';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/read'));

/** Every place a root appears, grouped by the form of the word. */
export function RootScreen({ letters }: { letters: string }) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const { data, error, isPending, refetch } = useRoot(letters);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const formPositions = useRef<Record<number, number>>({});

  const distribution = useMemo(() => {
    const counts = new Map<number, number>();
    for (const form of data?.forms ?? []) {
      for (const occurrence of form.occurrences) {
        const chapter = Number(occurrence.verseKey.split(':')[0]);
        if (Number.isInteger(chapter) && chapter >= 1 && chapter <= 114) {
          counts.set(chapter, (counts.get(chapter) ?? 0) + 1);
        }
      }
    }
    const values = Array.from({ length: 114 }, (_, index) => counts.get(index + 1) ?? 0);
    const top = [...counts.entries()]
      .sort(([chapterA, countA], [chapterB, countB]) => countB - countA || chapterA - chapterB)
      .slice(0, 5);
    return {
      values,
      top,
      surahs: counts.size,
      max: Math.max(0, ...values),
    };
  }, [data]);

  const jumpToForm = (index: number) => {
    const y = formPositions.current[index];
    if (y !== undefined) scroll.current?.scrollTo({ y: Math.max(0, y - 12), animated: true });
  };

  return (
    <View style={[styles.root, { backgroundColor: j.bg, paddingTop: insets.top + 8 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={leave} style={styles.back}>
        <Text style={[styles.backText, { color: j.accent }]}>‹ Back</Text>
      </Pressable>
      {data ? (
        <ScrollView
          ref={scroll}
          testID="root-list"
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
          keyboardShouldPersistTaps="handled"
        >
          <Glass style={styles.hero}>
            <Text
              accessibilityRole="header"
              accessibilityLanguage="ar"
              style={[styles.letters, { color: j.ink }]}
            >
              {data.letters.split('').join('  ')}
            </Text>
            {data.meaning.length > 0 ? (
              <View accessibilityLabel="Root meanings" style={styles.meanings}>
                {data.meaning.map((meaning) => (
                  <View key={meaning} style={[styles.meaningChip, { backgroundColor: j.goldFaint }]}>
                    <Text style={[styles.meaning, { color: j.ink }]}>{meaning}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            <View style={styles.stats}>
              <StatTile label="Occurrences" value={data.occurrences} />
              <StatTile label="Forms" value={data.forms.length} />
              <StatTile label="Surahs" value={distribution.surahs} />
            </View>
          </Glass>

          {distribution.top.length > 0 ? (
            <Glass style={styles.distribution}>
              <Text accessibilityRole="header" style={[styles.sectionTitle, { color: j.ink }]}>
                Across the Qur’an
              </Text>
              <View
                accessible
                accessibilityLabel={`Occurrences across ${distribution.surahs} surahs`}
                style={styles.sparkline}
              >
                {distribution.values.map((count, index) => (
                  <View
                    key={index}
                    style={[
                      styles.sparkBar,
                      {
                        height: count === 0 ? 3 : Math.max(5, (count / distribution.max) * 30),
                        backgroundColor: count === 0 ? j.track : j.accent,
                      },
                    ]}
                  />
                ))}
              </View>
              <View style={styles.topSurahs}>
                {distribution.top.map(([chapter, count]) => (
                  <View key={chapter} style={[styles.topSurah, { backgroundColor: j.goldFaint }]}>
                    <Text style={[styles.topSurahText, { color: j.ink }]}>
                      {`Surah ${chapter} · ${count}`}
                    </Text>
                  </View>
                ))}
              </View>
            </Glass>
          ) : null}

          {data.forms.length > 0 ? (
            <>
              <Text accessibilityRole="header" style={[styles.sectionTitle, styles.formsHeading, { color: j.ink }]}>
                Forms of this root
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.formNav}
                accessibilityLabel="Root forms navigation"
              >
                {data.forms.map((form, index) => (
                  <Pressable
                    key={`${form.lemma ?? form.formLabel}-${index}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Go to ${form.lemma ?? form.formLabel}, ${copy.countTimes(form.count)}`}
                    onPress={() => jumpToForm(index)}
                    style={[styles.formChip, { backgroundColor: j.surface, borderColor: j.glassEdge }]}
                  >
                    {form.lemma ? (
                      <Text accessibilityLanguage="ar" style={[styles.chipLemma, { color: j.ink }]}>
                        {form.lemma}
                      </Text>
                    ) : null}
                    <Text style={[styles.chipCount, { color: j.muted }]}>{copy.countTimes(form.count)}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              {data.forms.map((form, index) => (
                <RootFormCard
                  key={`${form.lemma ?? form.formLabel}-${index}`}
                  form={form}
                  onLayout={(y) => {
                    formPositions.current[index] = y;
                  }}
                />
              ))}
            </>
          ) : (
            <Glass style={styles.empty}>
              <Text accessibilityRole="header" style={[styles.emptyTitle, { color: j.ink }]}>
                No forms found
              </Text>
              <Text style={[styles.emptyText, { color: j.muted }]}>
                There are no recorded occurrences for this root yet.
              </Text>
            </Glass>
          )}
        </ScrollView>
      ) : (
        <View style={styles.pad}>
          {error && isRootsUnavailable(error) ? (
            <Text style={[styles.note, { color: j.soft }]}>{copy.rootsUnavailable}</Text>
          ) : error ? (
            <ErrorCard
              error={error}
              message={error instanceof ApiError && error.status === 404 ? error.message : copy.errorWord}
              onRetry={() => void refetch()}
            />
          ) : isPending ? (
            <View style={styles.skeleton}>
              <Shimmer width="100%" height={190} radius={24} />
              <Shimmer width="100%" height={88} radius={20} />
              <Shimmer width="100%" height={160} radius={20} />
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}

function StatTile({ label, value }: { label: string; value: number }) {
  const j = useJariya();
  return (
    <View style={[styles.statTile, { backgroundColor: j.goldFaint }]}>
      <Text style={[styles.statValue, { color: j.ink }]}>{value.toLocaleString()}</Text>
      <Text style={[styles.statLabel, { color: j.muted }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  back: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    paddingHorizontal: 20,
    alignSelf: 'flex-start',
  },
  backText: { fontFamily: 'Inter-SemiBold', fontSize: 17 },
  content: { paddingHorizontal: 20, gap: 16 },
  pad: { padding: 20 },
  skeleton: { gap: 14 },
  hero: { padding: 20, gap: 16, borderRadius: 24 },
  letters: {
    fontFamily: 'AmiriQuran',
    fontSize: 56,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  meanings: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  meaningChip: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 18 },
  meaning: { fontFamily: 'Inter-Medium', fontSize: 14 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statTile: {
    flexGrow: 1,
    flexBasis: 90,
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 16,
  },
  statValue: { fontFamily: 'Fraunces-SemiBold', fontSize: 22 },
  statLabel: { fontFamily: 'Inter-Medium', fontSize: 12, textAlign: 'center' },
  distribution: { padding: 16, gap: 12, borderRadius: 20 },
  sectionTitle: { fontFamily: 'Fraunces-SemiBold', fontSize: 17 },
  sparkline: {
    height: 34,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 1,
  },
  sparkBar: { flex: 1, minWidth: 1, borderRadius: 2 },
  topSurahs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  topSurah: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 14 },
  topSurahText: { fontFamily: 'Inter-Medium', fontSize: 12 },
  formsHeading: { marginTop: 2 },
  formNav: { gap: 8, paddingBottom: 2 },
  formChip: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 24,
    paddingHorizontal: 14,
  },
  chipLemma: { fontFamily: 'AmiriQuran', fontSize: 19 },
  chipCount: { fontFamily: 'Inter-Medium', fontSize: 12 },
  empty: { alignItems: 'center', padding: 24, gap: 8, borderRadius: 20 },
  emptyTitle: { fontFamily: 'Fraunces-SemiBold', fontSize: 18, textAlign: 'center' },
  emptyText: { fontFamily: 'Inter-Regular', fontSize: 15, textAlign: 'center' },
  note: { fontFamily: 'Inter-Regular', fontSize: 16 },
});
