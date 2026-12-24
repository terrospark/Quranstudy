import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Verse, Word } from '../../../api/types';
import { usePlayer } from '../../../audio/player';
import { copy } from '../../../copy';
import { useChapters } from '../../../api/queries';
import { useJariya } from '../../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../../theme/type';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { Icon } from '../../../ui/icons';
import { ActionButton } from '../../../ui/primitives/ActionButton';

/** What every game is given: its word, the ayah it stands in, and where to send the learner next. */
export interface GameProps {
  verse: Verse;
  word: Word;
  onNext: () => void;
}

/** `null` until the phone has said, so nothing is played over a screen reader by mistake. */
export function useScreenReader(): boolean | null {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isScreenReaderEnabled().then((v) => alive && setOn(v), () => alive && setOn(false));
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return on;
}

/** Longer than a double tap, shorter than reading a screen. */
const DOUBLE_TAP_MS = 350;

/** For a button that is ready as its screen opens, where the last one stood: a double tap must not press both. */
export function useLaterTap(onPress: () => void): () => void {
  const opened = useRef(0);
  useEffect(() => {
    opened.current = Date.now();
  }, []);
  return () => {
    // Either way round: a clock set back must not leave the button dead.
    if (Math.abs(Date.now() - opened.current) >= DOUBLE_TAP_MS) onPress();
  };
}

export const play = (word: Pick<Word, 'audioUrl'>) => {
  if (word.audioUrl) void usePlayer.getState().playWord(word.audioUrl);
};

/** The screen of a game: a thin line for how far the round is, the game, and a footer that never moves. */
export function GameFrame({ onClose, done, children, footer }: { onClose: () => void; done?: number; children: ReactNode; footer?: ReactNode }) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  return (
    <View testID="today-round" style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={copy.readerClose} onPress={onClose} style={[styles.close, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
          <Icon name="close" color={j.ink} size={20} />
        </Pressable>
        {done === undefined ? null : (
          <View accessible accessibilityRole="progressbar" accessibilityLabel={copy.todayTitle} accessibilityValue={{ min: 0, max: 100, now: Math.round(done * 100) }} style={[styles.track, { backgroundColor: j.ringTrack }]}>
            <View style={[styles.fill, { backgroundColor: j.accent, width: `${done * 100}%` }]} />
          </View>
        )}
      </View>
      <ScrollView contentContainerStyle={styles.body}>{children}</ScrollView>
      {footer ? <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>{footer}</View> : null}
    </View>
  );
}

/** What to do, and the meaning asked for. */
export function Ask({ children, meaning, again }: { children: string; meaning?: string; again?: boolean }) {
  const j = useJariya();
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={[again && copy.todayAgain, children, meaning].filter(Boolean).join(', ')} style={styles.ask}>
      {again ? <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.again, { color: j.accent }]}>{copy.todayAgain}</Text> : null}
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.askText, { color: j.soft }]}>{children}</Text>
      {meaning ? <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.meaning, { color: j.ink }]}>{meaning}</Text> : null}
    </View>
  );
}

/** A page of its own for an ayah, headed with where it stands. It fills the screen, and the ayah sits in its middle. */
export function AyahPage({ verseKey, children }: { verseKey: string; children: ReactNode }) {
  const j = useJariya();
  const chapters = useChapters();
  const [surah, ayah] = verseKey.split(':').map(Number);
  const name = chapters.data?.find((c) => c.id === surah)?.nameSimple ?? copy.surahNumber(surah);
  return (
    <View style={[styles.page, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.pageTitle, { color: j.soft }]}>{copy.reviewAyahTitle(name, ayah)}</Text>
      <View style={styles.pageBody}>{children}</View>
    </View>
  );
}

/**
 * The footer of a game. Its room is kept from the start, so an answer moves nothing: only the words
 * and buttons appear. Next is always a tap, never a timer.
 */
export function GameFooter({ said, word, onNext, ready, before }: { said: string | null; word?: Word; onNext: () => void; ready: boolean; /** Stands where the buttons will be until there is an answer. */ before?: ReactNode }) {
  const j = useJariya();
  useEffect(() => {
    if (said) AccessibilityInfo.announceForAccessibility(said);
  }, [said]);
  return (
    <View style={styles.foot}>
      <View style={styles.said}>
        {said ? <Text testID="today-said" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.saidText, { color: j.ink }]}>{said}</Text> : null}
      </View>
      <View style={styles.buttons}>
        {ready ? (
          <>
            {word?.audioUrl ? (
              <View style={styles.button}>
                <ActionButton label={copy.listen} variant="tinted" onPress={() => play(word)} />
              </View>
            ) : null}
            <View style={styles.button}>
              <ActionButton label={copy.quizNext} variant="filled" onPress={onNext} />
            </View>
          </>
        ) : before ? (
          <View style={styles.button}>{before}</View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 8, minHeight: 60 },
  close: { width: 44, height: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  track: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  body: { flexGrow: 1, gap: 20, paddingTop: 12, paddingHorizontal: 20, paddingBottom: 12, width: '100%', maxWidth: 640, alignSelf: 'center' },
  footer: { paddingTop: 4, paddingHorizontal: 20 },
  ask: { gap: 4, alignItems: 'center' },
  again: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  askText: { fontFamily: font.uiMedium, fontSize: 16, lineHeight: 22, textAlign: 'center' },
  meaning: { fontFamily: 'Fraunces-SemiBold', fontSize: 30, lineHeight: 38, textAlign: 'center' },
  page: { flexGrow: 1, borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, paddingVertical: 20, paddingHorizontal: 16, gap: 12 },
  pageTitle: { fontFamily: 'Inter-SemiBold', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  pageBody: { flexGrow: 1, justifyContent: 'center', gap: 12 },
  foot: { gap: 10, width: '100%', maxWidth: 600, alignSelf: 'center' },
  said: { minHeight: 46, justifyContent: 'center' },
  saidText: { fontFamily: font.uiMedium, fontSize: 16, lineHeight: 23, textAlign: 'center' },
  buttons: { minHeight: 50, flexDirection: 'row', gap: 12 },
  button: { flex: 1 },
});
