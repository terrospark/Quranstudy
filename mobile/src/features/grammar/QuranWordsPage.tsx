import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useVerseByKey } from '../../api/queries';
import type { Word } from '../../api/types';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { MushafAyah } from '../teacher/MushafAyah';
import { quranWordsOf, recallOf, verseKeyOf } from './quranWords';

/**
 * Words the Quran repeats most (ADR 0029): this rung's one or two with their meanings, then the
 * ones from earlier rungs with the meaning kept back until the Learner has tried to say it.
 * Remembering before looking is the whole exercise; nothing is marked, counted or sent to Review.
 */
export function QuranWordsPage({ waypointId }: { waypointId: string }) {
  const j = useJariya();
  const recall = recallOf(waypointId);
  return (
    <View testID="chapter-quran-words" style={styles.gap}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
        {copy.quranWordsTitle}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
        {copy.quranWordsHint}
      </Text>
      <View style={styles.tiles}>
        {quranWordsOf(waypointId).map((l) => (
          <QuranWord key={l} location={l} />
        ))}
      </View>
      {recall.length > 0 ? (
        <>
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.section, { color: j.ink }]}>
            {copy.quranWordsRecall}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
            {copy.quranWordsRecallHint}
          </Text>
          <View style={styles.tiles}>
            {recall.map((l) => (
              <QuranWord key={l} location={l} asked />
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

/** One Mushaf word by reference, with Quran Foundation's meaning under it: at once, or after a tap when `asked`. */
function QuranWord({ location, asked = false }: { location: string; asked?: boolean }) {
  const j = useJariya();
  const query = useVerseByKey(verseKeyOf(location));
  const [shown, setShown] = useState(!asked);
  const verse = query.data;
  const word = verse?.words.find((w) => w.location === location && w.charType === 'word');
  const gloss = word?.translation?.text?.trim();
  const press = (w: Word) => {
    if (w.audioUrl) void usePlayer.getState().playWord(w.audioUrl);
    if (!shown) void haptics.select();
    setShown(true);
  };

  if (!verse || !word || !gloss) {
    const failed = query.isError || verse !== undefined;
    return (
      <View testID={`quran-word-${location}`} style={[styles.tile, { borderColor: j.cardBorder, backgroundColor: j.bg }]}>
        {failed ? (
          <>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, styles.centre, { color: j.soft }]}>
              {copy.quranWordFailed}
            </Text>
            <Pressable
              testID={`quran-word-retry-${location}`}
              accessibilityRole="button"
              onPress={() => void query.refetch()}
              style={({ pressed }) => [styles.retry, { borderColor: j.gold }, pressed && styles.pressed]}
            >
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.retryText, { color: j.ink }]}>
                {copy.retry}
              </Text>
            </Pressable>
          </>
        ) : (
          <ActivityIndicator testID={`quran-word-loading-${location}`} color={j.gold} />
        )}
      </View>
    );
  }

  return (
    <View testID={`quran-word-${location}`} style={[styles.tile, { borderColor: shown ? j.gold : j.cardBorder, backgroundColor: j.bg }]}>
      <MushafAyah verse={{ ...verse, words: [word] }} size={38} speakGloss={shown} onWordPress={press} />
      {shown ? (
        <Text
          testID={`quran-word-meaning-${location}`}
          accessibilityLiveRegion={asked ? 'polite' : 'none'}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          style={[styles.meaning, { color: j.ink }]}
        >
          {gloss}
        </Text>
      ) : (
        <Pressable
          testID={`quran-word-show-${location}`}
          accessibilityRole="button"
          onPress={() => press(word)}
          style={({ pressed }) => [styles.retry, { borderColor: j.cardBorder }, pressed && styles.pressed]}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.retryText, { color: j.ink }]}>
            {copy.quranWordShow}
          </Text>
        </Pressable>
      )}
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, styles.centre, { color: j.soft }]}>
        {copy.rungAyahKey(verseKeyOf(location))}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 14 },
  title: { fontFamily: font.display, fontSize: 20, lineHeight: 26 },
  section: { fontFamily: font.display, fontSize: 17, lineHeight: 23, marginTop: 6 },
  small: { fontFamily: font.ui, fontSize: 13, lineHeight: 19 },
  centre: { textAlign: 'center' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    flexGrow: 1,
    flexBasis: 130,
    minHeight: 150,
    borderWidth: 1.5,
    borderRadius: 18,
    paddingHorizontal: 10,
    paddingVertical: 12,
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meaning: { fontFamily: font.uiSemiBold, fontSize: 16, lineHeight: 22, textAlign: 'center' },
  retry: { minHeight: 44, borderRadius: 22, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  retryText: { fontFamily: font.uiSemiBold, fontSize: 15, lineHeight: 21 },
  pressed: { opacity: 0.85 },
});
