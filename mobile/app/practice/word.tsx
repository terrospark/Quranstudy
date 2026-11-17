import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useActiveLearnerId } from '../../src/api/queries';
import { useVocabWords, type VocabWord } from '../../src/api/vocab';
import { copy } from '../../src/copy';
import { WordGrammarLine, WordLemmaSection } from '../../src/features/roots/WordGrammarSection';
import { useJariya } from '../../src/theme/theme';
import { ErrorCard } from '../../src/ui/ErrorCard';
import { Shimmer } from '../../src/ui/Shimmer';

const stateLabel = (state: VocabWord['state']) =>
  state === 'new' ? copy.filterNew : state === 'learning' ? copy.filterLearning : copy.filterMastered;

export default function PracticeWordRoute() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ lemma?: string }>();
  const lemma = Array.isArray(params.lemma) ? params.lemma[0] ?? '' : params.lemma ?? '';
  const learnerId = useActiveLearnerId();
  const words = useVocabWords(learnerId, { state: 'all', q: lemma || undefined, pos: 'all', sort: 'frequency' });
  const word = words.data?.pages.flatMap((page) => page.words).find((row) => row.lemma === lemma);

  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={copy.readerBack} onPress={() => router.back()} style={styles.back}>
          <Text style={[styles.backText, { color: j.accent }]}>‹ {copy.readerBack}</Text>
        </Pressable>
        <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{copy.wordDetailTitle}</Text>
        <View style={styles.back} />
      </View>
      {words.error ? (
        <ErrorCard error={words.error} onRetry={() => void words.refetch()} />
      ) : words.isPending ? (
        <View style={styles.loading}><Shimmer width="100%" height={120} radius={16} /></View>
      ) : word ? (
        <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}>
          <Text accessibilityRole="header" accessibilityLanguage="ar" style={[styles.lemma, { color: j.ink }]}>{word.lemma}</Text>
          <Text style={[styles.gloss, { color: j.soft }]}>{word.gloss}</Text>
          <Text style={[styles.meta, { color: j.muted }]}>
            {stateLabel(word.state)} · {copy.wordOccurrencesLabel(word.occurrences)}
          </Text>
          <View style={[styles.rule, { backgroundColor: j.outline }]} />
          <WordGrammarLine location={word.example} />
          <WordLemmaSection location={word.example} />
        </ScrollView>
      ) : (
        <Text style={[styles.missing, { color: j.soft }]}>{copy.wordNotFound}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  back: { minHeight: 44, minWidth: 64, justifyContent: 'center' },
  backText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 18 },
  body: { paddingHorizontal: 20, paddingTop: 28, gap: 12 },
  // An explicit line height keeps tall diacritics inside the box instead of rising into the header above.
  lemma: { fontFamily: 'AmiriQuran', fontSize: 44, lineHeight: 84, paddingTop: 12, textAlign: 'center', writingDirection: 'rtl' },
  gloss: { fontFamily: 'Inter-Medium', fontSize: 20, textAlign: 'center' },
  meta: { fontFamily: 'Inter-Regular', fontSize: 14, textAlign: 'center' },
  rule: { height: StyleSheet.hairlineWidth, marginVertical: 4 },
  loading: { padding: 20 },
  missing: { fontFamily: 'Inter-Regular', fontSize: 15, padding: 20 },
});
