import { useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useAnnounce } from '../../ui/a11y';
import { quranLtr } from '../../ui/quranDirection';
import { TeachText } from './ChapterPages';
import type { Notice, NoticePlace } from './content/notice';
import { plain } from './pages';
import { useWarm } from './Speak';
import { speak } from './speak';
import { TaughtWord } from './TaughtWord';
import { clipFor } from './voice';

/** In the order Arabic is read, so they are laid from the right like the words above them. */
const PLACES: readonly NoticePlace[] = ['start', 'middle', 'end'];
const NAME: Record<NoticePlace, () => string> = {
  start: () => copy.noticeStart,
  middle: () => copy.noticeMiddle,
  end: () => copy.noticeEnd,
};

/** Words stand side by side when there is room for them whole; otherwise one under another. */
export function sideBySide(words: readonly string[], width: number, fontScale: number): boolean {
  if (words.some((w) => /\s/.test(w))) return width >= 600 * Math.min(fontScale, MAX_FONT_SCALE);
  return width >= 350 * Math.min(fontScale, MAX_FONT_SCALE);
}

/**
 * Words that share one point, looked at before the rule is given (ADR 0030). One tap says where they
 * are alike, and the place lights up under each word whichever was tapped. It is a look, not a
 * question: nothing is marked, counted or called wrong.
 */
export function NoticePage({ notice, onNext }: { notice: Notice; onNext: () => void }) {
  const j = useJariya();
  const { width, fontScale } = useWindowDimensions();
  const [picked, setPicked] = useState<NoticePlace | null>(null);
  const open = picked !== null;
  const row = sideBySide(notice.words.map((w) => w.ar), width, fontScale);
  const alsoTrue = picked === null || picked === notice.place ? undefined : notice.also?.[picked];
  const reply = picked === null ? null : picked === notice.place ? copy.noticeSeen : (alsoTrue ?? copy.noticeLook(NAME[notice.place]()));
  useWarm(...notice.words.map((w) => w.ar));
  useAnnounce(reply === null ? null : `${reply} ${plain(notice.shares)}`);
  return (
    <View testID="chapter-notice" style={styles.gap}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
        {copy.noticeTitle}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.soft }]}>
        {copy.noticeHint}
      </Text>
      <View testID="notice-words" style={row ? styles.row : styles.stack}>
        {notice.words.map((w, i) => {
          const clip = clipFor(w.ar);
          return (
            <Pressable
              key={w.ar}
              testID={`notice-word-${i}`}
              accessibilityRole={clip === null ? 'text' : 'button'}
              accessibilityLabel={`${w.ar}, ${plain(w.en)}`}
              accessibilityHint={clip === null ? undefined : copy.voiceListen}
              disabled={clip === null}
              onPress={() => {
                if (clip !== null) speak(clip);
              }}
              style={({ pressed }) => [
                styles.word,
                row && styles.share,
                { backgroundColor: j.bg, borderColor: open ? j.gold : j.cardBorder },
                pressed && { backgroundColor: withAlpha(j.gold, 0.12) },
              ]}
            >
              <TaughtWord text={w.ar} size={row ? 30 : 36} signs={open ? [notice.sign] : []} />
              <View style={styles.bar}>
                {PLACES.map((p) => {
                  const lit = open && p === notice.place;
                  return (
                    <View
                      key={p}
                      testID={lit ? `notice-lit-${i}` : undefined}
                      style={[styles.part, { backgroundColor: lit ? j.gold : withAlpha(j.ink, 0.16) }, lit && styles.lit]}
                    />
                  );
                })}
              </View>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.en, { color: j.soft }]}>
                {w.en}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {open ? (
        <>
          <View style={[styles.reply, { backgroundColor: withAlpha(j.gold, 0.1), borderColor: withAlpha(j.gold, 0.45) }]}>
            {/* The other place's true answer is lesson text and may hold taught Arabic. The rest is interface text, which keeps the interface's own direction. */}
            {alsoTrue !== undefined ? (
              <TeachText text={alsoTrue} testID="notice-reply" />
            ) : (
              <Text testID="notice-reply" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.ink }]}>
                {reply}
              </Text>
            )}
            <TeachText text={notice.shares} testID="notice-shares" />
          </View>
          <Pressable
            testID="notice-next"
            accessibilityRole="button"
            onPress={onNext}
            style={({ pressed }) => [styles.filled, { backgroundColor: j.buttonFill }, pressed && styles.pressed]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.button, { color: j.buttonInk }]}>
              {copy.routePracticeNext}
            </Text>
          </Pressable>
        </>
      ) : (
        <View style={styles.places}>
          {PLACES.map((p) => (
            <Pressable
              key={p}
              testID={`notice-${p}`}
              accessibilityRole="button"
              onPress={() => {
                void haptics.select();
                setPicked(p);
              }}
              style={({ pressed }) => [styles.place, { borderColor: j.gold, backgroundColor: j.card }, pressed && styles.pressed]}
            >
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.button, { color: j.ink }]}>
                {NAME[p]()}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 14 },
  title: { fontFamily: font.display, fontSize: 20, lineHeight: 26 },
  body: { fontFamily: font.ui, fontSize: 16, lineHeight: 23 },
  row: { ...quranLtr, flexDirection: 'row-reverse', gap: 8 },
  stack: { gap: 8 },
  word: { borderWidth: 1.5, borderRadius: 18, paddingHorizontal: 8, paddingTop: 4, paddingBottom: 10, alignItems: 'center', gap: 4 },
  share: { flex: 1, minWidth: 0 },
  // The start is on the right here too, under the start of the word.
  bar: { ...quranLtr, flexDirection: 'row-reverse', alignItems: 'center', gap: 3, width: 84, maxWidth: '90%', height: 8 },
  part: { flex: 1, height: 3, borderRadius: 2 },
  lit: { height: 8, borderRadius: 4 },
  en: { fontFamily: font.ui, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  places: { ...quranLtr, flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 },
  place: { flexGrow: 1, flexBasis: 88, minHeight: 52, borderRadius: 26, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  reply: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8 },
  filled: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  button: { fontFamily: font.uiSemiBold, fontSize: 16, lineHeight: 22 },
  pressed: { opacity: 0.85 },
});
