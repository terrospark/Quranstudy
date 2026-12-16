import { useLocalSearchParams } from 'expo-router';
import { router } from '../../src/navigation/router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '../../src/api/client';
import { useActiveLearnerId } from '../../src/api/queries';
import { useLemma, useWordRoot } from '../../src/api/roots';
import { useStartWord, useVocabWords, type VocabWord } from '../../src/api/vocab';
import { copy } from '../../src/copy';
import { WordGrammarLine, WordLemmaSection } from '../../src/features/roots/WordGrammarSection';
import { WordRootLink } from '../../src/features/roots/WordRootLink';
import { useJariya } from '../../src/theme/theme';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { ErrorCard } from '../../src/ui/ErrorCard';
import { Glass } from '../../src/ui/Glass';
import { Shimmer } from '../../src/ui/Shimmer';

const stateLabel = (state: VocabWord['state']) =>
  state === 'new' ? copy.filterNew : state === 'learning' ? copy.filterLearning : 'Known';

export default function PracticeWordRoute() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ lemma?: string }>();
  const lemma = Array.isArray(params.lemma) ? params.lemma[0] ?? '' : params.lemma ?? '';
  const learnerId = useActiveLearnerId();
  const words = useVocabWords(learnerId, { state: 'all', q: lemma || undefined, pos: 'all', sort: 'frequency' });
  const word = words.data?.pages.flatMap((page) => page.words).find((row) => row.lemma === lemma);
  const example = word?.example ?? '';
  const lemmaData = useLemma(example);
  const rootData = useWordRoot(example);
  const start = useStartWord(learnerId);
  const [capMessage, setCapMessage] = useState('');
  const surahCount = useMemo(
    () => new Set((lemmaData.data?.occurrences ?? []).map((occurrence) => Number(occurrence.verseKey.split(':')[0]))).size,
    [lemmaData.data?.occurrences],
  );
  const rootLetters = rootData.data?.root?.letters;
  const capReached = start.error instanceof ApiError && start.error.code === 'new_word_daily_cap_reached';

  const beginLearning = () => {
    if (!word) return;
    setCapMessage('');
    start.mutate(
      { lemma: word.lemma, example: word.example },
      {
        onError: (error) => {
          if (error instanceof ApiError && error.code === 'new_word_daily_cap_reached') {
            setCapMessage("You've reached today's new-word limit.");
          }
        },
      },
    );
  };

  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.readerBack}
          onPress={() => router.back()}
          style={styles.back}
        >
          <Text style={[styles.backText, { color: j.accent }]}>‹ {copy.readerBack}</Text>
        </Pressable>
        <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
          {copy.wordDetailTitle}
        </Text>
        <View style={styles.back} />
      </View>
      {words.error ? (
        <ErrorCard error={words.error} onRetry={() => void words.refetch()} />
      ) : words.isPending ? (
        <ScrollView contentContainerStyle={styles.loading}>
          <Shimmer width="100%" height={260} radius={24} />
          <Shimmer width="100%" height={44} radius={16} />
          <Shimmer width="100%" height={84} radius={16} />
        </ScrollView>
      ) : word ? (
        <ScrollView
          contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}
          keyboardShouldPersistTaps="handled"
        >
          <Glass style={styles.hero}>
            <Text
              accessibilityRole="header"
              accessibilityLanguage="ar"
              style={[styles.lemma, { color: j.ink }]}
            >
              {word.lemma}
            </Text>
            <Text style={[styles.gloss, { color: j.soft }]}>{word.gloss}</Text>
            <View style={styles.statusRow}>
              <View style={[styles.statusPill, { backgroundColor: j.goldFaint }]}>
                <Text style={[styles.statusText, { color: j.ink }]}>{stateLabel(word.state)}</Text>
              </View>
              <Text style={[styles.meta, { color: j.muted }]}>
                {copy.wordOccurrencesLabel(word.occurrences)}
              </Text>
            </View>
            <View style={styles.stats}>
              <StatTile label="Occurrences" value={word.occurrences} />
              {lemmaData.data ? <StatTile label="Surahs" value={surahCount} /> : null}
              {rootLetters ? (
                <StatTile label="Root letters" value={rootLetters.split('').join(' ')} />
              ) : null}
            </View>
          </Glass>

          <View style={styles.actions}>
            {word.state === 'new' ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={start.isSuccess ? 'In your word path' : 'Learn this word'}
                accessibilityState={{ disabled: start.isPending, busy: start.isPending }}
                disabled={start.isPending || start.isSuccess}
                onPress={beginLearning}
                style={[styles.primaryButton, { backgroundColor: j.buttonFill }]}
              >
                <Text style={[styles.primaryText, { color: j.buttonInk }]}>
                  {start.isPending ? 'Adding…' : start.isSuccess ? 'In your word path' : 'Learn this word'}
                </Text>
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="In your word path"
                onPress={() => router.push('/practice/word-path')}
                style={[styles.primaryButton, { backgroundColor: j.buttonFill }]}
              >
                <Text style={[styles.primaryText, { color: j.buttonInk }]}>In your word path</Text>
              </Pressable>
            )}
          </View>
          {capReached || capMessage ? (
            <Text accessibilityRole="alert" style={[styles.errorText, { color: j.soft }]}>
              {capMessage || "You've reached today's new-word limit."}
            </Text>
          ) : start.error ? (
            <Text accessibilityRole="alert" style={[styles.errorText, { color: j.soft }]}>
              {start.error.message}
            </Text>
          ) : null}

          <WordGrammarLine location={word.example} variant="chips" />
          <WordRootLink location={word.example} />
          <WordLemmaSection location={word.example} variant="cards" />
        </ScrollView>
      ) : (
        <Text style={[styles.missing, { color: j.soft }]}>{copy.wordNotFound}</Text>
      )}
    </View>
  );
}

function StatTile({ label, value }: { label: string; value: number | string }) {
  const j = useJariya();
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      style={[styles.statTile, { backgroundColor: j.goldFaint }]}
    >
      <Text style={[styles.statValue, { color: j.ink }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: j.muted }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  back: { minHeight: 44, minWidth: 64, justifyContent: 'center' },
  backText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 18 },
  body: { paddingHorizontal: 20, paddingTop: 8, gap: 14 },
  loading: { paddingHorizontal: 20, paddingTop: 20, gap: 14 },
  hero: { borderRadius: 24, padding: 18, gap: 8 },
  // Keep tall diacritics inside the box instead of rising into the header above.
  lemma: {
    fontFamily: 'AmiriQuran',
    fontSize: 44,
    lineHeight: 84,
    paddingTop: 12,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  gloss: { fontFamily: 'Inter-Medium', fontSize: 20, textAlign: 'center' },
  statusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  statusPill: { minHeight: 32, borderRadius: 16, justifyContent: 'center', paddingHorizontal: 12 },
  statusText: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
  meta: { fontFamily: 'Inter-Regular', fontSize: 14 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, paddingTop: 4 },
  statTile: {
    minWidth: 96,
    minHeight: 62,
    flexGrow: 1,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },
  statValue: { fontFamily: 'Fraunces-SemiBold', fontSize: 18, textAlign: 'center' },
  statLabel: { fontFamily: 'Inter-Regular', fontSize: 12, textAlign: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  primaryButton: {
    minHeight: 48,
    flexGrow: 1,
    flexBasis: 180,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryText: { fontFamily: 'Inter-SemiBold', fontSize: 16, textAlign: 'center' },
  errorText: { fontFamily: 'Inter-Regular', fontSize: 14 },
  missing: { fontFamily: 'Inter-Regular', fontSize: 15, padding: 20 },
});
