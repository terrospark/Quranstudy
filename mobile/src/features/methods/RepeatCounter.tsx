import { QuranText } from '../../ui/QuranText';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import type { Verse } from '../../api/types';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { arabicLineHeight } from '../../theme/arabicLine';
import { useJariya } from '../../theme/theme';
import { Glass } from '../../ui/Glass';
import { Loading } from '../hifzTest/HifzTestSession';
import { useReaderSettings } from '../reader/readerSettings';
import type { MethodStep } from './methods';
import { quranLtr } from '../../ui/quranDirection';

interface RepeatCounterProps {
  step: MethodStep;
  count: number;
  onCount: (n: number) => void;
  onNext: () => void;
  verses: Verse[];
  /** The ayat could not be loaded; a step that shows them says so instead of staying blank. */
  failed?: boolean;
}

/**
 * One repeat step: a large tap target that counts recitations of the step's ayat, shown
 * while reading (`look`) or covered when saying them from memory. The Quran text never
 * animates and is always the whole ayah as the API returned it.
 */
export function RepeatCounter({ step, count, onCount, onNext, verses, failed }: RepeatCounterProps) {
  const j = useJariya();
  const fontScale = useReaderSettings((s) => s.fontScale);
  // Peek is a plain toggle (a hold gesture is not usable with a screen reader). It covers
  // again on every tap and undo, and when the step or the count prop changes.
  const [peeking, setPeeking] = useState(false);
  const moment = `${step.kind}|${step.stage}|${step.look}|${step.repeats}|${step.verseKeys.join(',')}|${count}`;
  const [lastMoment, setLastMoment] = useState(moment);
  if (lastMoment !== moment) {
    setLastMoment(moment);
    setPeeking(false);
  }

  const target = step.repeats;
  const shown = Math.min(Math.max(count, 0), target);
  const atTarget = shown >= target;
  const visible = step.look || peeking;
  const stepVerses = step.verseKeys
    .map((key) => verses.find((v) => v.verseKey === key))
    .filter((v): v is Verse => v !== undefined);

  const tap = () => {
    if (atTarget) return;
    setPeeking(false);
    const next = shown + 1;
    if (next >= target) void haptics.complete();
    else void haptics.tick();
    onCount(next);
  };
  const undo = () => {
    if (shown <= 0) return;
    setPeeking(false);
    onCount(shown - 1);
  };

  return (
    <View style={styles.wrap}>
      <Glass style={styles.card}>
        {visible && stepVerses.length === 0 ? (
          failed ? (
            <Text style={[styles.prompt, { color: j.ink }]}>{copy.errorMemorize}</Text>
          ) : (
            <Loading />
          )
        ) : visible ? (
          <View style={styles.verses}>
            {stepVerses.map((v) => (
              <QuranText
                key={v.verseKey}
                accessibilityLanguage="ar"
                style={[
                  styles.arabic,
                  { color: j.ink, fontSize: 30 * fontScale, lineHeight: arabicLineHeight(30 * fontScale) },
                ]}
              >
                {v.textUthmani}
              </QuranText>
            ))}
          </View>
        ) : (
          <View style={[styles.cover, { backgroundColor: j.surface, borderColor: j.outline }]}>
            <Text style={[styles.prompt, { color: j.ink }]}>{copy.methodRepeatMemory}</Text>
          </View>
        )}
        {!step.look ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={peeking ? copy.methodPeekHide : copy.methodPeek}
            accessibilityState={{ expanded: peeking }}
            onPress={() => setPeeking(!peeking)}
            style={[styles.peek, { borderColor: j.outline }]}
          >
            <Text style={[styles.peekText, { color: j.soft }]}>{peeking ? copy.methodPeekHide : copy.methodPeek}</Text>
          </Pressable>
        ) : null}
      </Glass>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.methodTapToCount}
        accessibilityValue={{ text: copy.methodCount(shown, target) }}
        accessibilityState={{ disabled: atTarget }}
        onPress={tap}
        style={[
          styles.tap,
          { backgroundColor: atTarget ? j.surface : j.buttonFill, borderColor: j.accent },
        ]}
      >
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1.3}
          style={[styles.tapCount, { color: atTarget ? j.ink : j.buttonInk }]}
        >
          {copy.methodCount(shown, target)}
        </Text>
      </Pressable>
      <Text
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.hint, { color: j.soft }]}
      >
        {copy.methodTapToCount}
      </Text>

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: shown <= 0 }}
          disabled={shown <= 0}
          onPress={undo}
          style={styles.undo}
        >
          <Text style={[styles.undoText, { color: shown <= 0 ? j.muted : j.soft }]}>{copy.methodUndo}</Text>
        </Pressable>
        {atTarget ? (
          <Pressable
            testID="method-next-primary"
            accessibilityRole="button"
            onPress={onNext}
            style={[styles.next, { backgroundColor: j.buttonFill }]}
          >
            <Text style={[styles.nextText, { color: j.buttonInk }]}>{copy.methodNext}</Text>
          </Pressable>
        ) : (
          <Pressable testID="method-next-quiet" accessibilityRole="button" onPress={onNext} style={styles.undo}>
            <Text style={[styles.undoText, { color: j.soft }]}>{copy.methodNext}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 16, alignItems: 'center' },
  card: { padding: 20, gap: 16, alignSelf: 'stretch' },
  verses: { gap: 14 },
  arabic: { fontFamily: 'AmiriQuran', writingDirection: 'rtl', textAlign: 'right', ...quranLtr },
  cover: {
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 32,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  prompt: { fontFamily: 'Fraunces-SemiBold', fontSize: 20, lineHeight: 28, textAlign: 'center' },
  peek: {
    minHeight: 48,
    paddingHorizontal: 24,
    borderRadius: 22,
    borderWidth: 1,
    justifyContent: 'center',
    alignSelf: 'center',
  },
  peekText: { fontFamily: 'Inter-Medium', fontSize: 15 },
  tap: {
    width: 128,
    height: 128,
    borderRadius: 64,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tapCount: { fontFamily: 'Fraunces-SemiBold', fontSize: 26, paddingHorizontal: 12, textAlign: 'center' },
  hint: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 22, textAlign: 'center' },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', alignSelf: 'stretch' },
  undo: { minHeight: 48, paddingHorizontal: 16, justifyContent: 'center' },
  undoText: { fontFamily: 'Inter-Medium', fontSize: 16 },
  next: { minHeight: 48, paddingHorizontal: 28, borderRadius: 22, justifyContent: 'center' },
  nextText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
});
