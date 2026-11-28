import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useActiveLearnerId } from '../../api/queries';
import { useVocabSummary } from '../../api/vocab';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Card } from '../../ui/primitives/Card';
import { PracticeRows, VocabHeader } from './PracticeSections';

/** Where each Words row leads; the SwiftUI twin pushes the same routes. */
export const WORDS_ROUTES = {
  quick: '/practice/length?mode=meaning',
  custom: '/practice/surah',
  words: '/practice/words',
  audio: '/practice/length?mode=audio',
  review: '/practice/length?mode=review',
  bySurah: '/practice/surah',
  wordPath: '/practice/word-path',
} as const;

export function openWords(route: (typeof WORDS_ROUTES)[keyof typeof WORDS_ROUTES]) {
  void haptics.select();
  router.push(route as never);
}

/** Back to wherever Words was opened from; Learn when it was opened cold (a link). */
export function leaveWords() {
  if (router.canGoBack()) router.back();
  else router.replace('/learn' as never);
}

/** Words home: quick practice first, then every other way to practise the words of the Quran. */
export function WordsHome() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const learnerId = useActiveLearnerId();
  const vocab = useVocabSummary(learnerId);
  const summary = vocab.data;

  return (
    <View testID="words-home" style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
      <View style={styles.bar}>
        <Pressable accessibilityRole="button" accessibilityLabel={copy.readerBack} onPress={leaveWords} style={styles.back}>
          <Text style={[styles.backText, { color: j.accent }]}>‹ {copy.readerBack}</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
        <View style={styles.heading}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
            {copy.wordsHomeTitle}
          </Text>
          <Text style={[styles.sub, { color: j.soft }]}>{copy.wordsHomeSub}</Text>
        </View>
        {learnerId ? (
          <>
            <VocabHeader
              summary={summary}
              error={vocab.error ?? null}
              onRetry={() => void vocab.refetch()}
              onCustom={() => openWords(WORDS_ROUTES.custom)}
              onQuick={() => openWords(WORDS_ROUTES.quick)}
            />
            <PracticeRows
              summary={summary}
              dueCount={summary?.due ?? 0}
              onWords={() => openWords(WORDS_ROUTES.words)}
              onAudio={() => openWords(WORDS_ROUTES.audio)}
              onReview={() => openWords(WORDS_ROUTES.review)}
              onWordsBySurah={() => openWords(WORDS_ROUTES.bySurah)}
              onWordPath={() => openWords(WORDS_ROUTES.wordPath)}
            />
          </>
        ) : (
          <Card style={styles.note}>
            <Text style={[styles.sub, { color: j.soft }]}>{copy.learnAddProfile}</Text>
          </Card>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  bar: { minHeight: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  back: { minHeight: 44, minWidth: 64, justifyContent: 'center' },
  backText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  content: { gap: 16, paddingTop: 4 },
  heading: { paddingHorizontal: 20, gap: 4 },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 30, lineHeight: 38 },
  sub: { fontFamily: 'Inter-Medium', fontSize: 15, lineHeight: 22 },
  note: { marginHorizontal: 20, padding: 18 },
});
