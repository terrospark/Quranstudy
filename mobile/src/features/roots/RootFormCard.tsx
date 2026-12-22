import { QuranText } from '../../ui/QuranText';
import { router } from '../../navigation/router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { RootForm } from '../../api/roots';
import { useActiveLearnerId } from '../../api/queries';
import { ApiError } from '../../api/errors';
import { useStartWord, useVocabWord } from '../../api/vocab';
import { copy } from '../../copy';
import { t } from '../../i18n/store';
import { useIsGuest } from '../../state/auth';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Glass } from '../../ui/Glass';
import { RootAyahRow } from './RootAyahRow';
import { grammarTerm } from './grammarTerms';
import { wordPageText } from './wordPageText';

const INITIAL_ROWS = 3;
const ROWS_PER_PAGE = 20;

interface Props {
  form: RootForm;
  onLayout: (y: number) => void;
}

/** One morphology form with a small initial sample and incremental ayah rendering. */
export function RootFormCard({ form, onLayout }: Props) {
  const j = useJariya();
  const [visibleCount, setVisibleCount] = useState(INITIAL_ROWS);
  const learnerId = useActiveLearnerId();
  const saved = useVocabWord(learnerId, form.lemma ?? '');
  const start = useStartWord(learnerId);
  // A guest has no learner to save the word for: the button opens sign-in instead of sitting disabled.
  const guest = useIsGuest();

  const ayahs = useMemo(() => {
    const byVerse = new Map<string, Set<string>>();
    for (const occurrence of form.occurrences) {
      const locations = byVerse.get(occurrence.verseKey) ?? new Set<string>();
      locations.add(occurrence.location);
      byVerse.set(occurrence.verseKey, locations);
    }
    return [...byVerse.entries()].map(([verseKey, locations]) => ({
      verseKey,
      locations: [...locations],
    }));
  }, [form.occurrences]);

  const state = start.isSuccess ? (start.data?.state ?? 'learning') : saved.data?.state ?? 'new';
  const label = state === 'mastered' ? copy.lessonKnown : state === 'learning' ? copy.filterLearning : wordPageText('add');
  const example = form.occurrences[0]?.location ?? '';
  const capReached = start.error instanceof ApiError && start.error.code === 'new_word_daily_cap_reached';
  const shown = ayahs.slice(0, visibleCount);
  const remaining = Math.max(0, ayahs.length - shown.length);
  const fitsSinglePage = ayahs.length <= INITIAL_ROWS + ROWS_PER_PAGE;
  const learnDisabled = guest ? false : !learnerId || !example || saved.isPending || start.isPending || state !== 'new';

  return (
    <View onLayout={(event) => onLayout(event.nativeEvent.layout.y)}>
      <Glass style={styles.card}>
        <View style={styles.heading}>
          {form.lemma ? (
            <QuranText accessibilityLanguage="ar" style={[styles.lemma, { color: j.ink }]}>
              {form.lemma}
            </QuranText>
          ) : null}
          <View style={[styles.countBadge, { backgroundColor: j.goldFaint }]}>
            <Text style={[styles.count, { color: j.ink }]}>{copy.countTimes(form.count)}</Text>
          </View>
        </View>
        <Text style={[styles.formLabel, { color: j.soft }]}>
          {form.gloss ? `${grammarTerm(form.formLabel)} · ${form.gloss}` : grammarTerm(form.formLabel)}
        </Text>
        {form.lemma ? (
          <View style={styles.learnRow}>
            <Text style={[styles.learnLabel, { color: j.muted }]}>{wordPageText('learn')}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={wordPageText('learnState', { state: label })}
              accessibilityState={{ disabled: learnDisabled }}
              disabled={learnDisabled}
              onPress={() => (guest ? router.push('/sign-in') : start.mutate({ lemma: form.lemma!, example }))}
              style={[
                styles.learnButton,
                {
                  backgroundColor: state === 'new' ? j.buttonFill : 'transparent',
                  borderColor: j.outline,
                },
              ]}
            >
              <Text style={[styles.learnButtonText, { color: state === 'new' ? j.buttonInk : j.muted }]}>
                {guest ? label : saved.isPending ? copy.readLoading : start.isPending ? wordPageText('adding') : label}
              </Text>
            </Pressable>
          </View>
        ) : null}
        {start.error ? (
          <Text accessibilityRole="alert" style={[styles.error, { color: j.error }]}>
            {capReached
              ? copy.wordPathLimitTryLater
              : copy.errorPractice}
          </Text>
        ) : null}
        <View style={[styles.ayahs, { borderTopColor: j.outline }]}>
          {shown.map((ayah) => (
            <RootAyahRow
              key={ayah.verseKey}
              verseKey={ayah.verseKey}
              locations={ayah.locations}
            />
          ))}
        </View>
        {ayahs.length > INITIAL_ROWS ? (
          <View style={styles.pagination}>
            {remaining > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  visibleCount === INITIAL_ROWS && fitsSinglePage
                    ? wordPageText('showAllAyahs', { n: ayahs.length })
                    : wordPageText('showMoreAyahs', { n: Math.min(ROWS_PER_PAGE, remaining) })
                }
                onPress={() =>
                  setVisibleCount((count) =>
                    count === INITIAL_ROWS && fitsSinglePage
                      ? ayahs.length
                      : Math.min(ayahs.length, count + ROWS_PER_PAGE),
                  )
                }
                style={styles.pageButton}
              >
                <Text style={[styles.pageText, { color: j.accent }]}>
                  {visibleCount === INITIAL_ROWS && fitsSinglePage
                    ? copy.profileShowAll(ayahs.length)
                    : wordPageText('showMoreLeft', { n: Math.min(ROWS_PER_PAGE, remaining), left: remaining })}
                </Text>
              </Pressable>
            ) : null}
            {visibleCount > INITIAL_ROWS ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('adhkar.sourceLess')}
                onPress={() => setVisibleCount(INITIAL_ROWS)}
                style={styles.pageButton}
              >
                <Text style={[styles.pageText, { color: j.accent }]}>{t('adhkar.sourceLess')}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </Glass>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, borderRadius: 20, gap: 8 },
  heading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  lemma: { flexGrow: 1, fontFamily: 'AmiriQuran', fontSize: 34, writingDirection: 'rtl' },
  countBadge: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 16 },
  count: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  formLabel: { fontFamily: 'Inter-Medium', fontSize: 15 },
  learnRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  learnLabel: { fontFamily: 'Inter-Medium', fontSize: 13 },
  learnButton: {
    minHeight: 44,
    minWidth: 60,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: 22,
  },
  learnButtonText: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  error: { fontFamily: 'Inter-Regular', fontSize: 13 },
  ayahs: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 4 },
  pagination: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 4 },
  pageButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 },
  pageText: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
});
