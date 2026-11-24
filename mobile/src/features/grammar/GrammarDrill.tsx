import { Children, useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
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
import { ItemBody, tryNumber, type QuestionView } from './ItemBody';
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
  /** Each new value scrolls the body back to the top (a new question, or a new try, opens at its prompt). */
  scrollKey?: string | number;
  /** Drawn after the children: the explanation and the save note, the part `reveal` brings into view. */
  tail?: ReactNode;
  /**
   * While truthy, each new value scrolls the body just far enough that the bottom of `tail` is in
   * view, and not at all when it already is, so the question stays on screen above it.
   */
  reveal?: string | false;
  children: ReactNode;
}

/** Room left under the revealed card when the body scrolls to it (the body's own bottom padding). */
const REVEAL_MARGIN = 24;

/** Top bar (close, "3 of 10", Hint), a scrolling body, and a pinned, safe-area-aware bottom bar. */
function Frame({ onClose, progress, onHint, footer, scrollKey, tail, reveal, children }: FrameProps) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const { reduceMotion } = useA11y();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const viewport = useRef(0);
  const offset = useRef(0);
  const tailBottom = useRef<number | null>(null);
  const revealing = useRef(reveal);
  useEffect(() => {
    revealing.current = reveal;
  }, [reveal]);
  useEffect(() => {
    offset.current = 0;
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [scrollKey]);
  // The least scroll that shows the whole tail; none when it already fits.
  const bringTailIntoView = useCallback(() => {
    if (!revealing.current || tailBottom.current === null || viewport.current === 0) return;
    const target = tailBottom.current + REVEAL_MARGIN - viewport.current;
    if (target > offset.current + 1) scroll.current?.scrollTo({ y: target, animated: !reduceMotion });
  }, [reduceMotion]);
  useEffect(() => {
    if (reveal) bringTailIntoView();
  }, [reveal, bringTailIntoView]);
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
        scrollEventThrottle={32}
        onScroll={(e) => {
          offset.current = e.nativeEvent.contentOffset.y;
        }}
        onLayout={(e) => {
          viewport.current = e.nativeEvent.layout.height;
        }}
      >
        {children}
        {tail ? (
          <View
            style={styles.tail}
            onLayout={(e) => {
              const { y, height } = e.nativeEvent.layout;
              tailBottom.current = y + height;
              // A save note can grow the tail after the answer; keep its bottom in view.
              bringTailIntoView();
            }}
          >
            {tail}
          </View>
        ) : null}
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
 * What follows a checked answer. The explanation card's space is reserved from the first render of
 * a question (drawn invisible and hidden from screen readers), so nothing jumps when it appears.
 * Right: "That's right!" and the explanation. After two wrong tries: "Here's the right answer" and
 * the explanation. A wrong try: only a slim "Not quite" banner with a nudge, nothing given away.
 */
function Explanation({ v }: { v: QuestionView }) {
  const j = useJariya();
  const { reduceMotion } = useA11y();
  const done = v.wasRight || v.revealed;
  const wrong = v.answered && !done;
  const shown = useSharedValue(done ? 1 : 0);
  const banner = useSharedValue(wrong ? 1 : 0);
  useEffect(() => {
    const to = (x: number) => (reduceMotion ? x : withTiming(x, { duration: FADE_MS }));
    shown.value = to(done ? 1 : 0);
    banner.value = to(wrong ? 1 : 0);
  }, [done, wrong, reduceMotion, shown, banner]);
  const cardStyle = useAnimatedStyle(() => ({ opacity: shown.value }));
  const bannerStyle = useAnimatedStyle(() => ({ opacity: banner.value }));

  const status = v.wasRight ? copy.grammarRight : v.revealed ? copy.grammarRevealed : copy.grammarWrong;
  const spoken = done ? `${status} ${v.question.item.explanation}` : `${copy.grammarWrong}. ${copy.grammarWrongNudge}`;
  // Android reads the live regions below; iOS ignores live regions, so it gets one explicit announcement.
  useEffect(() => {
    if (Platform.OS !== 'ios' || !v.answered) return;
    AccessibilityInfo.announceForAccessibility(spoken);
  }, [v.answered, spoken]);

  if (wrong) {
    return (
      <Animated.View testID="grammar-wrong-banner" style={[styles.banner, { backgroundColor: j.card }, bannerStyle]}>
        <Icon name="close" color={j.error} size={18} />
        <View style={styles.bannerText}>
          <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.status, { color: j.error }]}>
            {copy.grammarWrong}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.nudge, { color: j.soft }]}>
            {copy.grammarWrongNudge}
          </Text>
        </View>
      </Animated.View>
    );
  }

  const colour = v.wasRight || !v.answered ? j.chipOn : j.accent;
  return (
    <Animated.View
      testID="grammar-explanation"
      accessibilityElementsHidden={!done}
      importantForAccessibility={done ? 'auto' : 'no-hide-descendants'}
      style={cardStyle}
    >
      <Card style={styles.explain}>
        <View style={styles.statusRow}>
          <Icon name={v.revealed ? 'info' : 'check'} color={colour} size={18} />
          <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.status, { color: colour }]}>
            {/* Before an answer this holds the longer line, so the reserved space fits either. */}
            {done ? status : copy.grammarRevealed}
          </Text>
        </View>
        <MixedText maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.explainText, { color: j.ink }]}>
          {v.question.item.explanation}
        </MixedText>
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

/** Past this OS text scale the footer buttons always stack. */
const STACK_FONT_SCALE = 1.4;
/** Below this row width two buttons always stack (a half-width button is under 160 pt on a 320 pt phone). */
const STACK_WIDTH = 360;
/** An ActionButton's height with a one-line label, plus a little slack; a taller one has wrapped. */
const BUTTON_ONE_LINE = 64;

/**
 * Two buttons side by side; stacked on a narrow screen, at large text, or whenever a label would
 * wrap in a half-width button (each button reports its height; one taller than the other means a
 * wrapped label).
 */
function ActionRow({ children }: { children: ReactNode }) {
  const { fontScale, width } = useWindowDimensions();
  const [wraps, setWraps] = useState(false);
  const heights = useRef<number[]>([]);
  const slots = Children.toArray(children).filter(Boolean);
  const stack = slots.length > 1 && (fontScale >= STACK_FONT_SCALE || width < STACK_WIDTH || wraps);
  return (
    <View style={[styles.actions, stack && styles.actionsStacked]}>
      {slots.map((child, i) => (
        <View
          key={i}
          style={stack ? undefined : styles.actionSlot}
          onLayout={(e) => {
            if (stack) return;
            heights.current[i] = e.nativeEvent.layout.height;
            const [a = 0, b = 0] = heights.current;
            if (Math.abs(a - b) > 4 || Math.max(a, b) > BUTTON_ONE_LINE) setWraps(true);
          }}
        >
          {child}
        </View>
      ))}
    </View>
  );
}


/** "Try again" after a wrong answer, "Check" for an unchecked build; Next is always there. */
function QuestionActions({ v }: { v: QuestionView }) {
  const { answer } = v.question;
  const done = v.wasRight || v.revealed;
  const wrong = v.answered && !done;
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
        variant={done ? 'filled' : 'outline'}
        tone={done ? 'teal' : undefined}
        disabled={!done}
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
          // A new try counts as a new key: after Try again the question opens at its prompt again.
          scrollKey={`${v.index}:${tryNumber(v)}`}
          reveal={(v.wasRight || v.revealed) && `${v.index}:${v.saveFailed}:${v.savedOffline}`}
          footer={<QuestionActions v={v} />}
          tail={
            <>
              <SaveNote v={v} />
              <Explanation key={`explain-${v.index}`} v={v} />
            </>
          }
        >
          {topicId ? null : (
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.topicTag, { color: j.accent }]}>
              {v.topic.title}
            </Text>
          )}
          <ItemBody key={`body-${v.index}`} v={v} />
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
  tail: { gap: 16 },
  explain: { padding: 16, gap: 8 },
  banner: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
  bannerText: { flex: 1, gap: 2 },
  nudge: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 21 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  status: { fontFamily: 'Inter-SemiBold', fontSize: 16, lineHeight: 22, flexShrink: 1 },
  explainText: { fontFamily: 'CrimsonPro-Regular', fontSize: 17, lineHeight: 25 },
  saveRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12 },
  saveText: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20, flexShrink: 1 },
  saveQuiet: { textAlign: 'center' },
  linkButton: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  link: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
});
