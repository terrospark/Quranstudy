import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useVerseByKey } from '../../api/queries';
import type { Verse, Word } from '../../api/types';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useAnnounce } from '../../ui/a11y';
import { translationForDisplay } from '../reader/VerseTile';
import { MushafAyah, type WordFrame } from '../teacher/MushafAyah';
import type { AyahOf } from './ayahOf';

/** The words of the ayah that answer it, or null when the ayah that came back does not hold them all. */
export function wordsToFind(ayah: AyahOf, verse: Verse): Word[] | null {
  const words = ayah.words.flatMap((p) => verse.words.filter((w) => w.charType === 'word' && w.position === p));
  return words.length === ayah.words.length ? words : null;
}

/**
 * The rung's idea inside a real ayah (ADR 0029). The ayah, its words, their meanings and the
 * translation all come from Quran Foundation and are drawn from the Mushaf; Jariya only says what
 * to look for. A tap on any other word tells what that word means, so nothing here is a mistake,
 * and nothing is counted. The way on is always open: the Quran is never a gate.
 */
export function AyahPage({ ayah, onNext }: { ayah: AyahOf; onNext: () => void }) {
  const j = useJariya();
  const query = useVerseByKey(ayah.verseKey);
  const [tapped, setTapped] = useState<readonly string[]>([]);
  const [last, setLast] = useState<Word | null>(null);
  const verse = query.data;
  const answers = verse ? wordsToFind(ayah, verse) : null;

  const gloss = last?.translation?.text?.trim();
  const whole = answers !== null && answers.every((w) => tapped.includes(w.location));
  useAnnounce([gloss ? copy.rungAyahWord(gloss) : '', whole ? copy.rungAyahFound : ''].join(' '), last?.location);

  if (!verse || !answers) {
    const failed = query.isError || (verse !== undefined && answers === null);
    return (
      <View testID="chapter-ayah" style={styles.gap}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
          {copy.rungAyahTitle}
        </Text>
        {failed ? (
          <>
            <Text testID="ayah-failed" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.soft }]}>
              {copy.rungAyahFailed}
            </Text>
            <Pressable
              testID="ayah-retry"
              accessibilityRole="button"
              onPress={() => void query.refetch()}
              style={({ pressed }) => [styles.outline, { borderColor: j.gold }, pressed && styles.pressed]}
            >
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonText, { color: j.ink }]}>
                {copy.retry}
              </Text>
            </Pressable>
          </>
        ) : (
          <ActivityIndicator testID="ayah-loading" color={j.gold} />
        )}
      </View>
    );
  }

  const wanted = answers.map((w) => w.location);
  const left = wanted.filter((l) => !tapped.includes(l)).length;
  const frames: Record<string, WordFrame> = {};
  for (const l of tapped) if (wanted.includes(l)) frames[l] = 'marked';

  const press = (word: Word) => {
    if (word.audioUrl) void usePlayer.getState().playWord(word.audioUrl);
    setLast(word);
    if (tapped.includes(word.location)) return;
    const right = wanted.includes(word.location);
    setTapped([...tapped, word.location]);
    if (right && left === 1) void haptics.success();
    else void haptics.select();
  };

  const meaning = translationForDisplay(verse.translations[0]?.text ?? '').trim();
  return (
    <View testID="chapter-ayah" style={styles.gap}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
        {copy.rungAyahTitle}
      </Text>
      <Text testID="ayah-find" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.ink }]}>
        {copy.rungAyahFind(ayah.find)}
      </Text>
      <View style={[styles.slate, { borderColor: whole ? j.gold : j.cardBorder, backgroundColor: j.bg }]}>
        <MushafAyah verse={verse} frames={frames} size={32} onWordPress={press} />
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
          {copy.rungAyahKey(ayah.verseKey)}
        </Text>
      </View>
      <Text testID="ayah-word" accessibilityLiveRegion="polite" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, styles.centre, { color: j.soft }]}>
        {gloss ? copy.rungAyahWord(gloss) : ' '}
      </Text>
      {whole ? (
        <>
          <Text testID="ayah-found" accessibilityLiveRegion="polite" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.goldText }]}>
            {copy.rungAyahFound}
          </Text>
          {meaning ? (
            <View style={styles.meaning}>
              <Text testID="ayah-meaning" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.translation, { color: j.ink }]}>
                {meaning}
              </Text>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
                {verse.translations[0]?.resourceName || 'Saheeh International'}
              </Text>
            </View>
          ) : null}
          <Pressable
            testID="ayah-next"
            accessibilityRole="button"
            onPress={onNext}
            style={({ pressed }) => [styles.filled, { backgroundColor: j.buttonFill }, pressed && styles.pressed]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonText, { color: j.buttonInk }]}>
              {copy.routePracticeNext}
            </Text>
          </Pressable>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 14 },
  title: { fontFamily: font.display, fontSize: 20, lineHeight: 26 },
  body: { fontFamily: font.ui, fontSize: 16, lineHeight: 23 },
  small: { fontFamily: font.ui, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  centre: { textAlign: 'center' },
  slate: { borderWidth: 1.5, borderRadius: 22, paddingHorizontal: 10, paddingVertical: 14, gap: 8 },
  meaning: { gap: 4 },
  translation: { fontFamily: font.display, fontSize: 18, lineHeight: 26, textAlign: 'center' },
  filled: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  outline: { minHeight: 48, borderRadius: 24, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  buttonText: { fontFamily: font.uiSemiBold, fontSize: 16, lineHeight: 22 },
  pressed: { opacity: 0.85 },
});
