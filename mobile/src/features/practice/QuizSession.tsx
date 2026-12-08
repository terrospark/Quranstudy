import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { QuizMode } from '../../api/vocab';
import { copy } from '../../copy';
import { Icon } from '../../ui/icons';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Shimmer } from '../../ui/Shimmer';
import { QuizCard } from './QuizCard';
import { QuizSummary } from './QuizSummary';
import { useQuizSession } from './useQuizSession';
import { MAX_FONT_SCALE } from '../../theme/type';

interface Props {
  mode: QuizMode;
  count: number;
  chapter?: number;
  from?: number;
  to?: number;
  onClose: () => void;
}

function Frame({ onClose, progress, children }: { onClose: () => void; progress?: { now: number; total: number }; children: ReactNode }) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.readerClose}
          onPress={onClose}
          style={[styles.close, { backgroundColor: j.card, borderColor: j.cardBorder }]}
        >
          <Icon name="close" color={j.ink} size={20} />
        </Pressable>
        {progress ? (
          <>
            <View
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={copy.grammarProgress(progress.now, progress.total)}
              accessibilityValue={{ min: 0, max: progress.total, now: progress.now }}
              style={[styles.track, { backgroundColor: j.ringTrack }]}
            >
              <View style={[styles.fill, { backgroundColor: j.accent, width: `${(progress.now / Math.max(1, progress.total)) * 100}%` }]} />
            </View>
            <Text accessibilityElementsHidden importantForAccessibility="no" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.progress, { color: j.soft }]}>
              {copy.grammarProgress(progress.now, progress.total)}
            </Text>
          </>
        ) : null}
      </View>
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}>{children}</ScrollView>
    </View>
  );
}

/**
 * One vocabulary quiz: meaning, word, audio or review. Pauses the chapter player (as review
 * does), answers each pick to the server, and ends with the summary.
 */
export function QuizSession({ mode, count, chapter, from, to, onClose }: Props) {
  const j = useJariya();
  const v = useQuizSession({ mode, count, chapter, from, to });

  switch (v.phase) {
    case 'nolearner':
    case 'empty':
      return (
        <Frame onClose={onClose}>
          <Text style={[styles.nothing, { color: j.soft }]}>{copy.quizNothing}</Text>
        </Frame>
      );
      case 'error':
      return (
        <Frame onClose={onClose}>
          <ErrorCard error={v.error} message={copy.errorPractice} onRetry={v.retry} />
        </Frame>
      );
    case 'loading':
      return (
        <Frame onClose={onClose}>
          <View accessible accessibilityLabel={copy.grammarLoading} accessibilityRole="progressbar">
            <Shimmer width="100%" height={260} radius={20} />
          </View>
        </Frame>
      );
    case 'summary':
      return (
        <Frame onClose={onClose}>
          <QuizSummary correct={v.correct} total={v.total} masteredCount={v.masteredCount} onDone={onClose} onPracticeAgain={v.practiceAgain} />
        </Frame>
      );
    case 'question':
      return (
        <Frame onClose={onClose} progress={{ now: v.index + 1, total: v.total }}>
          <QuizCard
            question={v.question}
            picked={v.picked}
            onPick={v.pick}
            arabicPrompt={v.arabicPrompt}
            audioUrl={v.audioUrl}
            onPlayAudio={v.playAudio}
          />
          {v.saveFailed && (
            <View style={styles.saveFailed}>
              <Text style={[styles.saveFailedText, { color: j.error }]}>{copy.quizSaveFailed}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={copy.quizRetry} onPress={v.retrySave} style={styles.retryButton}>
                <Text style={[styles.retryText, { color: j.accent }]}>{copy.quizRetry}</Text>
              </Pressable>
            </View>
          )}
          {v.answered && <ActionButton label={copy.quizNext} variant="filled" onPress={v.next} />}
        </Frame>
      );
  }
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 8, minHeight: 60 },
  close: { width: 44, height: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  progress: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
  track: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  body: { gap: 20, paddingTop: 8, paddingHorizontal: 20 },
  nothing: { fontFamily: 'Inter-Regular', fontSize: 16, textAlign: 'center', marginTop: 40 },
  saveFailed: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  saveFailedText: { fontFamily: 'Inter-Regular', fontSize: 14 },
  retryButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  retryText: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
});
