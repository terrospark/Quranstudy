import { router } from 'expo-router';
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useChapters } from '../../api/queries';
import { isRootsUnavailable, useRoot } from '../../api/roots';
import { ApiError } from '../../api/errors';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Glass } from '../../ui/Glass';
import { Shimmer } from '../../ui/Shimmer';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { RootFormCard } from './RootFormCard';
import { rootSummary } from './rootSummary';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/read'));

/** Every place a root appears, grouped by the form of the word. */
/** Form cards mounted at a time: each asks for its word and its ayat, so a long root comes in as it is read. */
export const FORMS_PER_PAGE = 6;
/** How close to the end of the list (pt) before the next cards are mounted. */
const NEAR_END = 600;

export function RootScreen({ letters }: { letters: string }) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const { data, error, isPending, refetch } = useRoot(letters);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const formPositions = useRef<Record<number, number>>({});

  const summary = useMemo(() => (data ? rootSummary(data) : null), [data]);
  const chapters = useChapters()?.data;
  const surahName = (chapter: number) =>
    chapters?.find((c) => c.id === chapter)?.nameSimple ?? copy.surahNumber(chapter);

  const [mounted, setMounted] = useState(FORMS_PER_PAGE);
  const pendingJump = useRef<number | null>(null);
  const scrollToForm = (y: number) => scroll.current?.scrollTo({ y: Math.max(0, y - 12), animated: true });

  const jumpToForm = (index: number) => {
    const y = formPositions.current[index];
    if (y !== undefined) {
      scrollToForm(y);
      return;
    }
    // Not mounted yet: mount through to it, and go there once it has been laid out.
    pendingJump.current = index;
    setMounted((n) => Math.max(n, index + 1));
  };

  const onScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
    const left = contentSize.height - (contentOffset.y + layoutMeasurement.height);
    if (left < NEAR_END && data && mounted < data.forms.length) setMounted((n) => n + FORMS_PER_PAGE);
  };

  return (
    <View style={[styles.root, { backgroundColor: j.bg, paddingTop: insets.top + 8 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={copy.readerBack} onPress={leave} style={styles.back}>
        <Text style={[styles.backText, { color: j.accent }]}>{`‹ ${copy.readerBack}`}</Text>
      </Pressable>
      {data && summary ? (
        <ScrollView
          ref={scroll}
          testID="root-list"
          onScroll={onScroll}
          scrollEventThrottle={64}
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
            <Text style={[styles.count, { color: j.ink }]}>{copy.rootWordsInAyat(summary.words, summary.ayat)}</Text>
            {data.meaning.length > 0 ? (
              <View accessibilityLabel={copy.rootMeanings} style={styles.meanings}>
                {data.meaning.map((meaning) => (
                  <View key={meaning} style={[styles.meaningChip, { backgroundColor: j.goldFaint }]}>
                    <Text style={[styles.meaning, { color: j.ink }]}>{meaning}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            <Text style={[styles.everyPlace, { color: j.muted }]}>{copy.rootEveryPlace}</Text>
          </Glass>

          {summary.top.length > 0 ? (
            <Glass style={styles.distribution}>
              <Text accessibilityRole="header" style={[styles.sectionTitle, { color: j.ink }]}>
                {copy.rootAcrossSurahs}
              </Text>
              <View
                testID="root-map"
                accessible
                accessibilityLabel={copy.rootAcrossSpoken(summary.surahs)}
                style={styles.sparkline}
              >
                {summary.perSurah.map((count, index) => (
                  <View
                    key={index}
                    testID={`root-map-bar-${index + 1}`}
                    style={[
                      styles.sparkBar,
                      {
                        height: count === 0 ? 3 : Math.max(5, (count / summary.max) * 30),
                        backgroundColor: count === 0 ? j.track : j.accent,
                      },
                    ]}
                  />
                ))}
              </View>
              <View style={styles.topSurahs}>
                {summary.top.map(([chapter, count]) => (
                  <View key={chapter} style={[styles.topSurah, { backgroundColor: j.goldFaint }]}>
                    <Text style={[styles.topSurahText, { color: j.ink }]}>
                      {`${surahName(chapter)} · ${count}`}
                    </Text>
                  </View>
                ))}
              </View>
            </Glass>
          ) : null}

          {data.forms.length > 0 ? (
            <>
              <Text accessibilityRole="header" style={[styles.sectionTitle, styles.formsHeading, { color: j.ink }]}>
                {copy.rootTheWords(data.forms.length)}
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.formNav}
              >
                {data.forms.map((form, index) => (
                  <Pressable
                    key={`${form.lemma ?? form.formLabel}-${index}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${form.lemma ?? form.formLabel}, ${copy.countTimes(form.count)}`}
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
              <Text accessibilityRole="header" style={[styles.sectionTitle, styles.formsHeading, { color: j.ink }]}>
                {copy.rootInItsAyat}
              </Text>
              {data.forms.slice(0, mounted).map((form, index) => (
                <RootFormCard
                  key={`${form.lemma ?? form.formLabel}-${index}`}
                  form={form}
                  onLayout={(y) => {
                    formPositions.current[index] = y;
                    if (pendingJump.current === index) {
                      pendingJump.current = null;
                      scrollToForm(y);
                    }
                  }}
                />
              ))}
            </>
          ) : (
            <Glass style={styles.empty}>
              <Text accessibilityRole="header" style={[styles.emptyTitle, { color: j.ink }]}>
                {copy.rootNoForms}
              </Text>
              <Text style={[styles.emptyText, { color: j.muted }]}>
                {copy.rootNoFormsBody}
              </Text>
            </Glass>
          )}
          <Text style={[styles.credit, { color: j.muted }]}>{copy.rootsCredit}</Text>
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
  count: { fontFamily: 'Fraunces-SemiBold', fontSize: 20, textAlign: 'center' },
  everyPlace: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  credit: { fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 18, textAlign: 'center' },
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
