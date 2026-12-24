import { router } from '../../navigation/router';
import { withSessionLength } from '../settings/studyPrefs';
import { Pressable, StyleSheet, View } from 'react-native';
import { useActiveLearnerId } from '../../api/queries';
import { useVocabSummary } from '../../api/vocab';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { LargeTitle } from '../../ui/LargeTitle';
import { Card } from '../../ui/primitives/Card';
import { Column } from '../../ui/primitives/Column';
import { ErrorCard } from '../../ui/ErrorCard';
import { PracticeRows } from './PracticeSections';
import { PlayToday } from './today/PlayToday';
import { useTodayRound } from './today/useTodayRound';
import { Icon } from '../../ui/icons';

/** Where each Words row leads. */
export const WORDS_ROUTES = {
  quick: '/practice/length?mode=meaning',
  words: '/practice/words',
  audio: '/practice/length?mode=audio',
  review: '/practice/length?mode=review',
  bySurah: '/practice/surah',
  wordPath: '/practice/word-path',
} as const;

export function openWords(route: (typeof WORDS_ROUTES)[keyof typeof WORDS_ROUTES]) {
  void haptics.select();
  router.push(withSessionLength(route) as never);
}

/** Back to wherever Words was opened from; Learn when it was opened cold (a link). */
export function leaveWords() {
  if (router.canGoBack()) router.back();
  else router.replace('/learn' as never);
}

/** Words home: one large button for today's words, then every other way to practise, quieter, below. */
export function WordsHome() {
  const j = useJariya();
  const learnerId = useActiveLearnerId();
  const vocab = useVocabSummary(learnerId);
  const today = useTodayRound(learnerId);
  const summary = vocab.data;
  const error = (summary ? null : vocab.error) ?? (today.phase === 'error' ? today.error : null);

  return (
    <View testID="words-home" style={[styles.screen, { backgroundColor: j.bg }]}>
      <LargeTitle
        title={copy.wordsHomeTitle}
        top={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.readerBack}
            onPress={leaveWords}
            style={[styles.back, { backgroundColor: j.card, borderColor: j.cardBorder }]}
          >
            <Icon name="back" color={j.ink} size={20} />
          </Pressable>
        }
      >
        <Column wide style={styles.content}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.sub, styles.underTitle, { color: j.soft }]}>{copy.wordsHomeSub}</Text>
          {learnerId ? (
            <>
              <PlayToday today={today} />
              {error ? (
                <ErrorCard
                  error={error}
                  message={copy.errorPractice}
                  onRetry={() => {
                    if (vocab.error) void vocab.refetch();
                    if (today.phase === 'error') today.retry();
                  }}
                />
              ) : null}
              <PracticeRows
                summary={summary}
                dueCount={summary?.due ?? 0}
                onQuick={() => openWords(WORDS_ROUTES.quick)}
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
        </Column>
      </LargeTitle>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  back: { width: 44, height: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
  content: { gap: 16, paddingTop: 4, paddingBottom: 32 },
  sub: { fontFamily: font.uiMedium, fontSize: 15, lineHeight: 22 },
  // In line with the title above, which stands a little further in than the cards.
  underTitle: { paddingHorizontal: 4 },
  note: { padding: 18 },
});
