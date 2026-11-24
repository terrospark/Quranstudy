import { Children, useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { FADE_MS } from '../../theme/motion';
import { MAX_FONT_SCALE } from '../../theme/type';
import { useA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Card } from '../../ui/primitives/Card';
import { Shimmer } from '../../ui/Shimmer';
import { GrammarSummary } from './GrammarSummary';
import { ItemBody, type QuestionView } from './ItemBody';
import { MixedText } from './MixedText';
import { RuleSheet } from './RuleCard';
import { useGrammarDrill } from './useGrammarDrill';

interface Props {
  /** A topic drill; absent = mixed practice. */
  topicId?: string;
  /** Leaves the drill (the close button, Done, and the way out of an empty or failed drill). */
  onClose: () => void;
}

interface FrameProps {
  onClose: () => void;
  progress?: { index: number; total: number };
  onHint?: () => void;
  /** The pinned bottom bar; it sits above the home indicator and never scrolls away. */
  footer?: ReactNode;
  /** Each new value scrolls the body back to the top (a new question opens at its prompt). */
  scrollKey?: number;
  /**
   * While truthy, each new value scrolls the body to its end, so the explanation (and a save note
   * that appears under it later) below the fold comes into view.
   */
  revealEnd?: string | false;
  children: ReactNode;
}

/** Top bar (close, "3 of 10", Hint), a scrolling body, and a pinned, safe-area-aware bottom bar. */
function Frame({ onClose, progress, onHint, footer, scrollKey, revealEnd, children }: FrameProps) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const { reduceMotion } = useA11y();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [scrollKey]);
  useEffect(() => {
    if (revealEnd) scroll.current?.scrollToEnd({ animated: !reduceMotion });
  }, [revealEnd, reduceMotion]);
  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.readerClose}
          onPress={onClose}
          style={[styles.iconButton, { borderColor: j.outline }]}
        >
          <Icon name="close" color={j.ink} size={18} />
        </Pressable>
        <View style={styles.headerMiddle}>
          {progress ? (
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.progressText, { color: j.soft }]}>
              {copy.grammarProgress(progress.index + 1, progress.total)}
            </Text>
          ) : null}
        </View>
        {onHint ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.grammarHint}
            onPress={onHint}
            style={[styles.hintButton, { borderColor: j.outline }]}
          >
            <Icon name="sparkle" color={j.accent} size={16} />
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.hintText, { color: j.accent }]}>
              {copy.grammarHint}
            </Text>
          </Pressable>
        ) : (
          <View style={styles.headerSpacer} />
        )}
      </View>
      {progress ? (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={copy.grammarProgress(progress.index + 1, progress.total)}
          accessibilityValue={{ min: 0, max: progress.total, now: progress.index + 1 }}
          style={[styles.track, { backgroundColor: j.ringTrack }]}
        >
          <View
            style={[
              styles.fill,
              { backgroundColor: j.accent, width: `${((progress.index + 1) / Math.max(1, progress.total)) * 100}%` },
            ]}
          />
        </View>
      ) : null}
      <ScrollView
        ref={scroll}
        style={styles.scroll}
        contentContainerStyle={[styles.body, !footer && { paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
      {footer ? (
        <View
          style={[styles.footer, { paddingBottom: insets.bottom + 12, borderTopColor: j.cardBorder, backgroundColor: j.bg }]}
        >
          {footer}
        </View>
      ) : null}
    </View>
  );
}

/** A friendly line and one way forward, for the phases with nothing to practise. */
function Message({ text, action, onAction, secondary }: { text: string; action: string; onAction: () => void; secondary?: ReactNode }) {
  const j = useJariya();
  return (
    <View style={styles.message}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.messageText, { color: j.soft }]}>
        {text}
      </Text>
      <ActionButton label={action} variant="filled" onPress={onAction} />
      {secondary}
    </View>
  );
}

/**
 * The explanation card. Its space is reserved from the first render of a question (it is drawn,
 * invisible and hidden from screen readers, until the answer is checked), so nothing below it
 * jumps. Right: "That's right!" and the explanation. Wrong: "Not quite", nothing given away.
 */
function Explanation({ v }: { v: QuestionView }) {
  const j = useJariya();
  const { reduceMotion } = useA11y();
  const shown = useSharedValue(v.answered ? 1 : 0);
  const body = useSharedValue(v.wasRight ? 1 : 0);
  useEffect(() => {
    const to = (x: number) => (reduceMotion ? x : withTiming(x, { duration: FADE_MS }));
    shown.value = to(v.answered ? 1 : 0);
    body.value = to(v.wasRight ? 1 : 0);
  }, [v.answered, v.wasRight, reduceMotion, shown, body]);
  const cardStyle = useAnimatedStyle(() => ({ opacity: shown.value }));
  const bodyStyle = useAnimatedStyle(() => ({ opacity: body.value }));

  const status = v.wasRight ? copy.grammarRight : copy.grammarWrong;
  // Android reads the live region below; iOS ignores live regions, so it gets one explicit announcement.
  useEffect(() => {
    if (Platform.OS !== 'ios' || !v.answered) return;
    AccessibilityInfo.announceForAccessibility(v.wasRight ? `${status} ${v.question.item.explanation}` : status);
  }, [v.answered, v.wasRight, status, v.question.item.explanation]);

  const hidden = !v.answered;
  return (
    <Animated.View
      testID="grammar-explanation"
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      style={cardStyle}
    >
      <Card style={[styles.explain, v.answered && !v.wasRight ? { borderColor: j.error } : null]}>
        <View style={styles.statusRow}>
          <Icon name={v.wasRight ? 'check' : 'close'} color={v.wasRight ? j.chipOn : j.error} size={18} />
          <Text
            accessibilityLiveRegion="polite"
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[styles.status, { color: v.wasRight ? j.chipOn : j.error }]}
          >
            {/* Before an answer this holds the longer line, so the reserved space fits either. */}
            {v.answered ? status : copy.grammarWrong}
          </Text>
        </View>
        <Animated.View
          style={bodyStyle}
          accessibilityElementsHidden={!v.wasRight}
          importantForAccessibility={v.wasRight ? 'auto' : 'no-hide-descendants'}
        >
          <MixedText maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.explainText, { color: j.ink }]}>
            {v.question.item.explanation}
          </MixedText>
        </Animated.View>
      </Card>
    </Animated.View>
  );
}

/** A quiet line when this answer is saved on the phone, or a retry when it did not save. Never blocks. */
function SaveNote({ v }: { v: QuestionView }) {
  const j = useJariya();
  if (v.saveFailed) {
    return (
      <View style={styles.saveRow}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.saveText, { color: j.soft }]}>
          {copy.quizSaveFailed}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel={copy.quizRetry} onPress={v.retrySave} style={styles.linkButton}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.link, { color: j.accent }]}>
            {copy.quizRetry}
          </Text>
        </Pressable>
      </View>
    );
  }
  if (v.savedOffline) {
    return (
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.saveText, styles.saveQuiet, { color: j.muted }]}>
        {copy.grammarSavedOffline}
      </Text>
    );
  }
  return null;
}

/** Past this OS text scale the footer buttons stack. */
const STACK_FONT_SCALE = 1.4;

/** Two buttons side by side, stacked once text is large enough that a label would not fit a half-width button. */
function ActionRow({ children }: { children: ReactNode }) {
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale >= STACK_FONT_SCALE;
  return (
    <View style={[styles.actions, stacked && styles.actionsStacked]}>
      {Children.map(children, (child) => (child ? <View style={stacked ? undefined : styles.actionSlot}>{child}</View> : null))}
    </View>
  );
}

/** "Try again" after a wrong answer, "Check" for an unchecked build; Next is always there. */
function QuestionActions({ v }: { v: QuestionView }) {
  const { answer } = v.question;
  const wrong = v.answered && !v.wasRight;
  const build = answer.kind === 'build';
  let left: ReactNode = null;
  if (wrong) left = <ActionButton label={copy.grammarTryAgain} variant="outline" onPress={v.retry} />;
  else if (build && !v.answered) {
    left = <ActionButton label={copy.grammarCheck} variant="filled" disabled={answer.pool.length > 0} onPress={v.check} />;
  }
  return (
    <ActionRow>
      {left}
      <ActionButton
        label={copy.grammarNextQuestion}
        variant={v.wasRight ? 'filled' : 'outline'}
        tone={v.wasRight ? 'teal' : undefined}
        disabled={!v.wasRight}
        onPress={v.next}
      />
    </ActionRow>
  );
}

/** One grammar drill, from the first question to the summary. */
export function GrammarDrill({ topicId, onClose }: Props) {
  const j = useJariya();
  const v = useGrammarDrill({ topicId, onDone: onClose });
  const back = (text: string) => (
    <Frame onClose={onClose}>
      <Message text={text} action={copy.grammarEmptyAction} onAction={onClose} />
    </Frame>
  );

  switch (v.phase) {
    case 'nolearner':
      return back(copy.grammarNoLearner);
    case 'empty':
      return back(copy.grammarEmpty);
    case 'error':
      return (
        <Frame onClose={onClose}>
          <View style={styles.message}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.messageText, { color: j.soft }]}>
              {copy.grammarLoadError}
            </Text>
            <ActionButton label={copy.grammarRetry} variant="filled" onPress={v.retry} />
            <ActionButton label={copy.grammarEmptyAction} variant="outline" onPress={onClose} />
          </View>
        </Frame>
      );
    case 'loading':
      return (
        <Frame onClose={onClose}>
          <View accessible accessibilityLabel={copy.grammarLoading} accessibilityRole="progressbar" style={styles.loading}>
            <Shimmer width={180} height={26} radius={8} />
            <Shimmer width="100%" height={120} radius={16} />
            <Shimmer width="100%" height={56} radius={16} />
            <Shimmer width="100%" height={56} radius={16} />
          </View>
        </Frame>
      );
    case 'summary':
      return (
        <Frame
          onClose={onClose}
          footer={
            <ActionRow>
              <ActionButton label={copy.grammarAgain} variant="outline" onPress={v.practiceAgain} />
              <ActionButton label={copy.done} variant="filled" onPress={v.done} />
            </ActionRow>
          }
        >
          <GrammarSummary v={v} />
        </Frame>
      );
    case 'question':
      return (
        <Frame
          onClose={onClose}
          progress={{ index: v.index, total: v.total }}
          onHint={v.hint}
          scrollKey={v.index}
          revealEnd={v.answered && `${v.index}:${v.saveFailed}:${v.savedOffline}`}
          footer={<QuestionActions v={v} />}
        >
          {topicId ? null : (
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.topicTag, { color: j.accent }]}>
              {v.topic.title}
            </Text>
          )}
          <ItemBody key={`body-${v.index}`} v={v} />
          <SaveNote v={v} />
          <Explanation key={`explain-${v.index}`} v={v} />
          <RuleSheet topic={v.topic} visible={v.hintOpen} onClose={v.closeHint} />
        </Frame>
      );
  }
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 56 },
  iconButton: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  headerMiddle: { flex: 1, alignItems: 'center' },
  headerSpacer: { width: 44 },
  progressText: { fontFamily: 'Inter-SemiBold', fontSize: 15, textAlign: 'center' },
  hintButton: {
    minHeight: 44,
    minWidth: 44,
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  hintText: { fontFamily: 'Inter-SemiBold', fontSize: 15 },
  track: { height: 4, borderRadius: 2, marginHorizontal: 20, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2 },
  scroll: { flex: 1 },
  body: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 24, gap: 16 },
  footer: { paddingHorizontal: 20, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  actions: { flexDirection: 'row', gap: 12 },
  actionsStacked: { flexDirection: 'column' },
  actionSlot: { flex: 1 },
  message: { gap: 16, paddingTop: 32, alignItems: 'stretch' },
  messageText: { fontFamily: 'CrimsonPro-Regular', fontSize: 20, lineHeight: 28, textAlign: 'center' },
  loading: { gap: 16 },
  topicTag: { fontFamily: 'Inter-SemiBold', fontSize: 13, letterSpacing: 0.6, textTransform: 'uppercase' },
  explain: { padding: 16, gap: 8 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  status: { fontFamily: 'Inter-SemiBold', fontSize: 16, lineHeight: 22, flexShrink: 1 },
  explainText: { fontFamily: 'CrimsonPro-Regular', fontSize: 17, lineHeight: 25 },
  saveRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12 },
  saveText: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20, flexShrink: 1 },
  saveQuiet: { textAlign: 'center' },
  linkButton: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  link: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
});
