import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { radius, size as fontSize, space, text } from '../../theme/scale';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as typeTokens } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { BOOK_TEXT, bookTextLine } from './bookFace';
import { Headband, LeafFrame } from './Headband';
import { CH_AFTER_SALAH, CH_MORNING_EVENING, CH_SLEEP } from './logic';
import { BeadString } from './ornament';
import type { AdhkarSlot } from './types';

const AR_TITLE = 24;

/**
 * What the closing leaf says was finished. The four times of day the Today card names say so in
 * their own words ("Morning adhkar complete"); any other chapter (or the whole of chapter 27)
 * names itself under a small "Complete".
 */
export function closingHeading(chapterId: number, slot: AdhkarSlot | null, chapterTitle: string): { title: string; eyebrow: string | null } {
  if (chapterId === CH_MORNING_EVENING && slot === 'morning') return { title: copy.adhkar.closingMorning, eyebrow: null };
  if (chapterId === CH_MORNING_EVENING && slot === 'evening') return { title: copy.adhkar.closingEvening, eyebrow: null };
  if (chapterId === CH_AFTER_SALAH) return { title: copy.adhkar.closingAfterSalah, eyebrow: null };
  if (chapterId === CH_SLEEP) return { title: copy.adhkar.closingSleep, eyebrow: null };
  return { title: chapterTitle, eyebrow: copy.adhkar.completeEyebrow };
}

interface Props {
  title: string;
  eyebrow: string | null;
  /** The title is the chapter's Arabic name, set in the Arabic UI face (never the Mushaf's). */
  arabic: boolean;
  /** How many adhkar the chapter held: the string of beads is that long, every bead filled. */
  total: number;
  onToday(): void;
  onBook(): void;
  onAgain(): void;
}

/**
 * The page after the last dhikr: the same paper leaf, headband and gold rule as the adhkar before it,
 * with the finished string of beads, one line of du'a for the Learner, and three ways on. No score,
 * no streak: reading alone completes a chapter. It has no counter, so nothing is left to tap.
 */
export function ClosingLeaf({ title, eyebrow, arabic, total, onToday, onBook, onAgain }: Props) {
  const j = useJariya();
  return (
    <View style={styles.root} testID="adhkar-closing">
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        <View style={[styles.leaf, { backgroundColor: j.card }]}>
          <Headband />
          <View style={styles.body}>
            {/* One bead alone reads as a stray dot: a chapter of one dhikr (most of the book) has none. */}
            {total > 1 ? <BeadString total={total} done={total} testID="adhkar-closing-beads" /> : null}
            <View style={styles.words}>
              {eyebrow ? (
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.eyebrow, { color: j.goldText }]}>
                  {eyebrow}
                </Text>
              ) : null}
              <Text
                testID="adhkar-closing-title"
                accessibilityRole="header"
                accessibilityLanguage={arabic ? 'ar' : undefined}
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={arabic ? [styles.titleAr, { color: j.ink, fontSize: AR_TITLE, lineHeight: bookTextLine(AR_TITLE) }] : [styles.title, { color: j.ink }]}
              >
                {title}
              </Text>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.blessing, { color: j.soft }]}>
                {copy.adhkar.closingBlessing}
              </Text>
            </View>
          </View>
          <LeafFrame />
        </View>
        <View style={styles.actions}>
          <Pressable
            testID="adhkar-closing-today"
            accessibilityRole="button"
            accessibilityLabel={copy.adhkar.backToToday}
            onPress={onToday}
            style={({ pressed }) => [styles.primary, { backgroundColor: j.buttonFill }, pressed && styles.pressed]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.primaryText, { color: j.buttonInk }]}>
              {copy.adhkar.backToToday}
            </Text>
          </Pressable>
          <Pressable
            testID="adhkar-closing-book"
            accessibilityRole="button"
            accessibilityLabel={copy.adhkar.toBook}
            onPress={onBook}
            style={({ pressed }) => [styles.secondary, { borderColor: j.cardBorder }, pressed && styles.pressed]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.secondaryText, { color: j.ink }]}>
              {copy.adhkar.toBook}
            </Text>
          </Pressable>
          <Pressable
            testID="adhkar-closing-again"
            accessibilityRole="button"
            accessibilityLabel={copy.adhkar.readAgain}
            hitSlop={8}
            onPress={onAgain}
            style={({ pressed }) => [styles.again, pressed && styles.pressed]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.againText, { color: j.tintInk }]}>
              {copy.adhkar.readAgain}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.xl, gap: space.xl },
  leaf: { borderRadius: radius.card },
  body: { paddingHorizontal: space.xl, paddingVertical: space.xxl * 1.5, gap: space.xl, alignItems: 'center' },
  words: { gap: space.md, alignItems: 'center' },
  eyebrow: { fontFamily: typeTokens.uiMedium, ...text.caption, textTransform: 'uppercase', letterSpacing: 0.8 },
  title: { fontFamily: typeTokens.display, fontSize: fontSize.title2, lineHeight: 30, textAlign: 'center' },
  titleAr: { fontFamily: BOOK_TEXT, textAlign: 'center', writingDirection: 'rtl' },
  blessing: { fontFamily: typeTokens.reading, fontSize: 18, lineHeight: 27, textAlign: 'center' },
  actions: { gap: space.sm, alignItems: 'stretch' },
  primary: { minHeight: 52, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl },
  primaryText: { fontFamily: typeTokens.uiMedium, ...text.body },
  secondary: { minHeight: 52, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl },
  secondaryText: { fontFamily: typeTokens.uiMedium, ...text.body },
  again: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  againText: { fontFamily: typeTokens.uiMedium, ...text.subhead },
  pressed: { opacity: 0.72 },
});
