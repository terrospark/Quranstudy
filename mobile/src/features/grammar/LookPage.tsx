import { useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { quranLtr } from '../../ui/quranDirection';
import { Sounded } from './ChapterPages';
import type { ArEn } from './chapters';
import { pictureFor } from './content/pictures';
import { plain } from './pages';
import { spotLabel } from './PictureSpot';
import { signsFor } from './signs';
import { useWarm } from './Speak';
import { speak } from './speak';
import { hueOf, stageColours, StarStage, type Hue } from './StarStage';
import { TaughtWord } from './TaughtWord';
import { clipFor } from './voice';

/** How many cards stand side by side: one when large text meets a narrow window, four on a wide one. */
export function cardsAcross(width: number, fontScale: number): 1 | 2 | 4 {
  if (width >= 760) return 4;
  return fontScale > 1.3 && width < 560 ? 1 : 2;
}

// Two or four cards and their 10-point gaps must fit a 320-point phone (about 239 points inside the page).
export const CARD_WIDTH = { 1: '100%', 2: '47%', 4: '23.8%' } as const;

/** One new word: its picture, the word, and its meaning a tap away. A word no picture shows has its meaning open. */
function LookCard({ word, i, across, waypointId }: { word: ArEn; i: number; across: 1 | 2 | 4; waypointId: string }) {
  const j = useJariya();
  const { width } = useWindowDimensions();
  // Neighbouring cards take different colours.
  const hue = ((hueOf(waypointId) + i) % 4) as Hue;
  const c = stageColours(j, hue);
  const picture = pictureFor(word.ar);
  const [open, setOpen] = useState(picture === null);
  // Signs taught in this rung or the last stand on the word; older ones come back on a tap.
  const [tapped, setTapped] = useState(false);
  const signs = signsFor(word.ar, waypointId);
  const clip = clipFor(word.ar);
  const said = [word.ar, picture ? spotLabel(picture) : null, open ? plain(word.en) : null].filter(Boolean).join(', ');
  return (
    <Pressable
      testID={`look-card-${i}`}
      accessibilityRole="button"
      accessibilityLabel={said}
      accessibilityHint={open ? (clip === null ? undefined : copy.voiceListen) : copy.chapterExampleShow}
      accessibilityState={{ expanded: open }}
      onPress={() => {
        void haptics.select();
        setOpen(true);
        setTapped(true);
        if (clip !== null) speak(clip);
      }}
      style={({ pressed }) => [
        styles.card,
        (picture?.count ?? 1) > 1 && styles.counted,
        { width: CARD_WIDTH[across], backgroundColor: picture ? c.wash : j.bg, borderColor: open ? withAlpha(j.gold, 0.7) : picture ? c.edge : j.cardBorder },
        pressed && { backgroundColor: withAlpha(j.gold, 0.12) },
      ]}
    >
      {picture ? <StarStage use={picture} size={width < 360 ? 76 : 84} hue={hue} hidden /> : null}
      <TaughtWord text={word.ar} size={38} signs={tapped ? signs.tapped : signs.now} testID={`look-word-${i}`} />
      <Text
        testID={open ? `look-en-${i}` : undefined}
        accessibilityLiveRegion="polite"
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={[styles.en, { color: open ? j.goldText : j.soft }, !open && styles.closed]}
      >
        {open ? <Sounded text={word.en} /> : copy.chapterExampleShow}
      </Text>
      {clip === null ? null : (
        <View style={styles.sound}>
          <Icon name="sound" size={18} color={j.goldText} />
        </View>
      )}
    </Pressable>
  );
}

/**
 * The first thing a rung above the letters shows (ADR 0030): its new words, seen and heard before any rule.
 * The cards run from the right, the way Arabic is read.
 */
export function LookPage({ words, n, of, waypointId }: { words: readonly ArEn[]; n: number; of: number; waypointId: string }) {
  const j = useJariya();
  const { width, fontScale } = useWindowDimensions();
  const across = cardsAcross(width, fontScale);
  useWarm(...words.map((w) => w.ar));
  const allOpen = words.every((w) => pictureFor(w.ar) === null);
  const spoken = words.some((w) => clipFor(w.ar) !== null);
  return (
    <View testID="chapter-look" style={styles.gap}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
        {of > 1 ? copy.lookTitleOf(n + 1, of) : copy.lookTitle}
      </Text>
      {/* How the cards work is said once, on the first page of them. */}
      {n === 0 ? (
        <Text testID="look-hint" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.soft }]}>
          {allOpen ? (spoken ? copy.lookHintRead : copy.lookHintReadOnly) : spoken ? copy.lookHint : copy.lookHintSee}
        </Text>
      ) : null}
      <View testID="look-cards" style={styles.cards}>
        {words.map((w, i) => (
          <LookCard key={w.ar} word={w} i={i} across={across} waypointId={waypointId} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 14 },
  title: { fontFamily: font.display, fontSize: 20, lineHeight: 26 },
  body: { fontFamily: font.ui, fontSize: 16, lineHeight: 23 },
  // Right to left whatever language the app is in: the first word stands on the right.
  cards: { ...quranLtr, flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 10 },
  card: { minHeight: 120, borderWidth: 1.5, borderBottomWidth: 4, borderRadius: 20, paddingHorizontal: 8, paddingTop: 12, paddingBottom: 12, alignItems: 'center', justifyContent: 'center' },
  // Several things fill the whole square, so they start below the speaker sign.
  counted: { paddingTop: 32 },
  en: { fontFamily: font.uiSemiBold, fontSize: 16, lineHeight: 22, textAlign: 'center' },
  closed: { fontFamily: font.ui, fontSize: 14, lineHeight: 22, textDecorationLine: 'underline' },
  sound: { position: 'absolute', top: 9, left: 9 },
});
