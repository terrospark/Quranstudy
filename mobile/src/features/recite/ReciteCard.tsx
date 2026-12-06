import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { copy } from '../../copy';
import { arabicLineHeight } from '../../theme/arabicLine';
import { retryAmber } from '../../theme/accents';
import { blend, withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as typeTokens } from '../../theme/type';
import { Icon } from '../../ui/icons';
import { arabicA11y } from '../../ui/a11y';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Card } from '../../ui/primitives/Card';
import type { RecitePassage } from './useRecitePassage';
import type { ReciteView } from './useReciteSession';

export type ReciteCardProps = { view: ReciteView; passage: RecitePassage; onReview: () => void };

const WORD_SIZE = 28;

/** "Al-Fatihah · 1–7": the surah's name and the ayah numbers, nothing else. */
export function passageTitle(passage: RecitePassage): string {
  const range = passage.to > passage.from ? `${passage.from}–${passage.to}` : `${passage.from}`;
  return `${passage.surahName} · ${range}`;
}

/** The two lines under the words: where the learner is, then what that means. */
export function reciteStatus(view: ReciteView, ayat: number): { title: string; sub: string; slips: string | null } {
  const help = view.helped > 0 ? copy.reciteHelped(view.helped) : copy.reciteNoHelp;
  // Slips sit beside the helped count, and only when the learner is not mid-recitation.
  const slips = view.slips > 0 ? copy.reciteSlips(view.slips) : null;
  if (view.complete) return { title: copy.reciteAllDone(ayat), sub: help, slips };
  if (view.listening) return { title: copy.reciteListening, sub: copy.reciteProgress(view.said, view.total), slips: null };
  // Listening ended by itself, or never began: say so, and that one tap carries on.
  if (view.stopNote) {
    const title = view.stopNote === 'interrupted' ? copy.reciteStopInterrupted : view.stopNote === 'start-failed' ? copy.reciteStartFailed : copy.reciteStopped;
    return { title, sub: view.said === 0 ? copy.reciteTapMic : help, slips };
  }
  if (view.said === 0) return { title: copy.reciteReady, sub: copy.reciteTapMic, slips };
  return { title: copy.reciteProgress(view.said, view.total), sub: help, slips };
}

/** Why the microphone is not offered, in words, or null when it is. */
export function reciteBlocked(support: ReciteView['support']): string | null {
  if (support === 'unavailable') return copy.reciteUnavailable;
  if (support === 'denied') return copy.reciteDenied;
  return null;
}

export const openPhoneSettings = () => void Linking.openSettings();

/**
 * The passage as words and blanks, right to left, one card per ayah closed by its number in a
 * gold ring. A word that has not been said is a tinted box with no Arabic behind it; the next one
 * to say also has a gold outline, so the difference is shape as well as colour. Text is shown
 * exactly as the API sent it.
 */
export function ReciteWords({ words }: { words: ReciteView['words'] }) {
  const j = useJariya();
  const height = arabicLineHeight(WORD_SIZE);
  const ayat: { ayah: number; words: { word: ReciteView['words'][number]; i: number }[] }[] = [];
  words.forEach((word, i) => {
    const last = ayat[ayat.length - 1];
    if (last && last.ayah === word.ayah) last.words.push({ word, i });
    else ayat.push({ ayah: word.ayah, words: [{ word, i }] });
  });
  return (
    <View style={styles.ayat}>
      {ayat.map((a) => (
        <View
          key={a.ayah}
          testID={`recite-ayah-${a.ayah}`}
          style={[styles.ayahCard, { backgroundColor: j.card, borderColor: j.outline }]}
        >
          <View style={styles.words}>
            {a.words.map(({ word, i }) => {
              // A word to say again stays hidden, in a dashed amber box, and is named as such.
              if (word.state === 'retry') {
                const amber = retryAmber(j);
                return (
                  <View
                    key={word.key}
                    accessible
                    accessibilityLabel={copy.reciteRetryWord(i + 1)}
                    style={[
                      styles.blankBox,
                      {
                        height: height - 16,
                        backgroundColor: blend(withAlpha(amber, 0.18), j.card),
                        borderWidth: 2,
                        borderStyle: 'dashed',
                        borderColor: amber,
                      },
                    ]}
                  />
                );
              }
              if (word.state === 'hidden' || word.state === 'current') {
                const current = word.state === 'current';
                return (
                  <View
                    key={word.key}
                    accessible
                    accessibilityLabel={current ? copy.reciteCurrentWord(i + 1) : copy.reciteHiddenWord(i + 1)}
                    style={[
                      styles.blankBox,
                      { height: height - 16, backgroundColor: j.tintFill },
                      current && { borderWidth: 2, borderColor: j.gold },
                    ]}
                  />
                );
              }
              const helped = word.state === 'helped';
              return (
                <View
                  key={word.key}
                  style={[styles.word, helped && { borderBottomWidth: 2, borderStyle: 'dotted', borderBottomColor: j.goldText }]}
                >
                  <Text
                    {...arabicA11y}
                    accessibilityLabel={helped ? `${word.text}, ${copy.reciteHelpedWord}` : undefined}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[styles.arabic, { color: helped ? j.goldText : j.ink, lineHeight: height }]}
                  >
                    {word.text}
                  </Text>
                </View>
              );
            })}
            <View
              testID={`recite-ayah-number-${a.ayah}`}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={[styles.ayahNumber, { borderColor: j.gold }]}
            >
              <Text maxFontSizeMultiplier={1.3} style={[styles.ayahNumberText, { color: j.tintInk }]}>
                {a.ayah}
              </Text>
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

/** Recite aloud: each word of the learner's passage appears as the phone hears it. */
export function ReciteCard({ view, passage, onReview }: ReciteCardProps) {
  const j = useJariya();
  const blocked = reciteBlocked(view.support);
  const status = reciteStatus(view, passage.ayat.length);
  return (
    <View style={styles.card} testID="recite-card">
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
        {passageTitle(passage)}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.soft }]}>
        {copy.reciteBody}
      </Text>
      {view.support === 'checking' ? (
        <View accessible accessibilityRole="progressbar" accessibilityLabel={copy.grammarLoading} style={styles.loading}>
          <ActivityIndicator color={j.soft} />
        </View>
      ) : blocked ? (
        <Card style={styles.blocked}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.status, { color: j.ink }]}>
            {blocked}
          </Text>
          <View style={styles.buttons}>
            {view.support === 'denied' ? (
              <View style={styles.button}>
                <ActionButton label={copy.reciteOpenSettings} variant="filled" icon="settings" onPress={openPhoneSettings} />
              </View>
            ) : null}
            <View style={styles.button}>
              <ActionButton label={copy.nextUpReviewCta} variant="tinted" onPress={onReview} />
            </View>
          </View>
        </Card>
      ) : (
        <>
          <ReciteWords words={view.words} />
          <View style={[styles.panel, { backgroundColor: j.card, borderColor: j.outline }]}>
            {view.complete ? null : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={view.listening ? copy.reciteStop : copy.reciteStart}
                onPress={view.toggle}
                style={({ pressed }) => [
                  styles.mic,
                  { backgroundColor: view.listening ? j.gold : j.buttonFill },
                  pressed && styles.pressed,
                ]}
              >
                <Icon name={view.listening ? 'stop' : 'mic'} size={26} color={view.listening ? j.ink : j.buttonInk} />
              </Pressable>
            )}
            <View accessibilityLiveRegion="polite" style={styles.panelText}>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.status, { color: j.ink }]}>
                {status.title}
              </Text>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.sub, { color: j.soft }]}>
                {status.sub}
              </Text>
              {status.slips ? (
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.sub, { color: j.soft }]}>
                  {status.slips}
                </Text>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={view.complete ? copy.reciteStartAgain : copy.reciteShowWord}
              onPress={view.complete ? view.restart : view.peek}
              style={({ pressed }) => [styles.side, { backgroundColor: j.tintFill }, pressed && styles.pressed]}
            >
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.sideText, { color: j.tintInk }]}>
                {view.complete ? copy.reciteStartAgain : copy.reciteShowWord}
              </Text>
            </Pressable>
          </View>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.privacy, { color: j.soft }]}>
            {copy.recitePrivacy}
          </Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 20, gap: 14 },
  title: { fontFamily: typeTokens.display, fontSize: 20, lineHeight: 26 },
  body: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 21 },
  status: { fontFamily: 'Inter-SemiBold', fontSize: 15, lineHeight: 20 },
  sub: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  privacy: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18, textAlign: 'center' },
  blocked: { padding: 20, gap: 12 },
  loading: { minHeight: 96, alignItems: 'center', justifyContent: 'center' },
  ayat: { gap: 12 },
  ayahCard: { borderRadius: 24, borderWidth: 1, paddingTop: 10, paddingBottom: 14, paddingHorizontal: 12 },
  words: { flexDirection: 'row-reverse', flexWrap: 'wrap', alignItems: 'center', columnGap: 6, rowGap: 8 },
  word: { paddingHorizontal: 8 },
  arabic: { fontFamily: 'AmiriQuran', fontSize: WORD_SIZE, writingDirection: 'rtl', textAlign: 'center' },
  blankBox: { width: 64, borderRadius: 14 },
  ayahNumber: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  ayahNumberText: { fontFamily: 'Inter-SemiBold', fontSize: 13, lineHeight: 16 },
  panel: { borderRadius: 30, borderWidth: 1, paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  mic: { width: 60, height: 60, minHeight: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  panelText: { flexGrow: 1, flexShrink: 1, flexBasis: 120, gap: 4 },
  side: { minHeight: 48, paddingHorizontal: 16, borderRadius: 24, alignItems: 'center', justifyContent: 'center', flexGrow: 0 },
  sideText: { fontFamily: 'Inter-SemiBold', fontSize: 14, lineHeight: 18, textAlign: 'center' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  button: { flexGrow: 1, flexBasis: 140 },
  pressed: { opacity: 0.85 },
});
