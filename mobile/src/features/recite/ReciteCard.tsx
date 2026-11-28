import { ActivityIndicator, Linking, StyleSheet, Text, View } from 'react-native';
import { copy } from '../../copy';
import { arabicLineHeight } from '../../theme/arabicLine';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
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
export function reciteStatus(view: ReciteView, ayat: number): { title: string; sub: string } {
  const help = view.helped > 0 ? copy.reciteHelped(view.helped) : copy.reciteNoHelp;
  if (view.complete) return { title: copy.reciteAllDone(ayat), sub: help };
  if (view.listening) return { title: copy.reciteListening, sub: copy.reciteProgress(view.said, view.total) };
  if (view.said === 0) return { title: copy.reciteReady, sub: copy.reciteTapMic };
  return { title: copy.reciteProgress(view.said, view.total), sub: help };
}

/** Why the microphone is not offered, in words, or null when it is. */
export function reciteBlocked(support: ReciteView['support']): string | null {
  if (support === 'unavailable') return copy.reciteUnavailable;
  if (support === 'needs-download') return copy.reciteNeedsDownload;
  if (support === 'denied') return copy.reciteDenied;
  return null;
}

export const openPhoneSettings = () => void Linking.openSettings();

/**
 * The passage as words and blanks, right to left. A word that has not been said is a blank with no
 * Arabic behind it; the next one to say is a solid bar, the rest are outlines, so the difference
 * is shape as well as colour. Text is shown exactly as the API sent it.
 */
export function ReciteWords({ words }: { words: ReciteView['words'] }) {
  const j = useJariya();
  const height = arabicLineHeight(WORD_SIZE);
  return (
    <View style={styles.words}>
      {words.map((word, i) => {
        if (word.state === 'hidden' || word.state === 'current') {
          const current = word.state === 'current';
          return (
            <View
              key={word.key}
              accessible
              accessibilityLabel={current ? copy.reciteCurrentWord(i + 1) : copy.reciteHiddenWord(i + 1)}
              style={[styles.blankBox, { height }]}
            >
              <View
                style={[
                  styles.blank,
                  current
                    ? { backgroundColor: j.gold, borderColor: j.gold, height: 6 }
                    : { backgroundColor: 'transparent', borderColor: j.outline, height: 4 },
                ]}
              />
            </View>
          );
        }
        const helped = word.state === 'helped';
        return (
          <View
            key={word.key}
            style={[styles.word, helped && { borderBottomWidth: 2, borderStyle: 'dotted', borderBottomColor: j.soft }]}
          >
            <Text
              {...arabicA11y}
              accessibilityLabel={helped ? `${word.text}, ${copy.reciteHelpedWord}` : undefined}
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              style={[styles.arabic, { color: helped ? j.soft : j.ink, lineHeight: height }]}
            >
              {word.text}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** Recite aloud: each word of the learner's passage appears as the phone hears it. */
export function ReciteCard({ view, passage, onReview }: ReciteCardProps) {
  const j = useJariya();
  const blocked = reciteBlocked(view.support);
  const status = reciteStatus(view, passage.ayat.length);
  return (
    <Card style={styles.card} testID="recite-card">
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
        <>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.status, { color: j.ink }]}>
            {blocked}
          </Text>
          <View style={styles.buttons}>
            {view.support === 'needs-download' ? (
              <View style={styles.button}>
                <ActionButton label={copy.reciteDownload} variant="filled" icon="download" onPress={view.download} />
              </View>
            ) : null}
            {view.support === 'denied' ? (
              <View style={styles.button}>
                <ActionButton label={copy.reciteOpenSettings} variant="filled" icon="settings" onPress={openPhoneSettings} />
              </View>
            ) : null}
            <View style={styles.button}>
              <ActionButton label={copy.nextUpReviewCta} variant="tinted" onPress={onReview} />
            </View>
          </View>
        </>
      ) : (
        <>
          <ReciteWords words={view.words} />
          <View accessibilityLiveRegion="polite">
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.status, { color: j.ink }]}>
              {status.title}
            </Text>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.soft }]}>
              {status.sub}
            </Text>
          </View>
          <View style={styles.buttons}>
            {view.complete ? (
              <View style={styles.button}>
                <ActionButton label={copy.reciteStartAgain} variant="filled" onPress={view.restart} />
              </View>
            ) : (
              <>
                <View style={styles.button}>
                  <ActionButton
                    label={view.listening ? copy.reciteStop : copy.reciteStart}
                    variant="filled"
                    icon={view.listening ? 'stop' : 'mic'}
                    onPress={view.toggle}
                  />
                </View>
                <View style={styles.button}>
                  <ActionButton label={copy.reciteShowWord} variant="tinted" onPress={view.peek} />
                </View>
              </>
            )}
          </View>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.privacy, { color: j.soft }]}>
            {copy.recitePrivacy}
          </Text>
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 20, padding: 20, gap: 12 },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 22, lineHeight: 28 },
  body: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  status: { fontFamily: 'Inter-SemiBold', fontSize: 16, lineHeight: 22 },
  privacy: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18, textAlign: 'center' },
  loading: { minHeight: 96, alignItems: 'center', justifyContent: 'center' },
  words: { flexDirection: 'row-reverse', flexWrap: 'wrap', columnGap: 10, rowGap: 4, justifyContent: 'center' },
  word: { paddingHorizontal: 2 },
  arabic: { fontFamily: 'AmiriQuran', fontSize: WORD_SIZE, writingDirection: 'rtl', textAlign: 'center' },
  blankBox: { width: 44, justifyContent: 'flex-end', paddingBottom: 14 },
  blank: { borderRadius: 3, borderWidth: 1 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  button: { flexGrow: 1, flexBasis: 140 },
});
