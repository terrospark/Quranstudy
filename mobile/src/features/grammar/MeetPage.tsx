import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useAnnounce } from '../../ui/a11y';
import { AR, arLine } from './arabicFace';
import type { Meeting } from './pages';
import { SpeakButton } from './Speak';

/**
 * Before any rule (ADR 0029): one of the rung's sentences, and a guess at what it means. One pick,
 * and the meaning shows whichever it was. It is a guess, so it is never called wrong and never
 * counted: trying first is what makes the explanation that follows stick.
 */
export function MeetPage({ meeting, onNext }: { meeting: Meeting; onNext: () => void }) {
  const j = useJariya();
  const [picked, setPicked] = useState<number | null>(null);
  const open = picked !== null;
  const after = picked === meeting.answer ? copy.meetGuessed : copy.meetShown;
  useAnnounce(open ? `${after} ${meeting.options[meeting.answer]}` : null);
  return (
    <View testID="chapter-meet" style={styles.gap}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
        {copy.meetTitle}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.soft }]}>
        {copy.meetHint}
      </Text>
      <View style={[styles.slate, { borderColor: open ? j.gold : j.cardBorder, backgroundColor: j.bg }]}>
        <Text testID="meet-sentence" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.arabic, { color: j.ink }]}>
          {meeting.ar}
        </Text>
        <View style={styles.speak}>
          <SpeakButton text={meeting.ar} testID="meet-speak" />
        </View>
      </View>
      <View style={styles.options}>
        {meeting.options.map((o, i) => {
          const is = open && i === meeting.answer;
          return (
            <Pressable
              key={o}
              testID={`meet-option-${i}`}
              accessibilityRole="button"
              accessibilityState={{ disabled: open, selected: is }}
              accessibilityLabel={is ? `${o}, ${copy.meetMeans}` : o}
              disabled={open}
              onPress={() => {
                void haptics.select();
                setPicked(i);
              }}
              style={({ pressed }) => [
                styles.option,
                { borderColor: is ? j.gold : j.cardBorder, backgroundColor: is ? withAlpha(j.gold, 0.1) : j.card },
                is && styles.is,
                open && !is && styles.other,
                pressed && styles.keyDown,
              ]}
            >
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.optionText, { color: j.ink }]}>
                {o}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {open ? (
        <>
          <Text testID="meet-after" accessibilityLiveRegion="polite" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.ink }]}>
            {after}
          </Text>
          <Pressable
            testID="meet-next"
            accessibilityRole="button"
            onPress={onNext}
            style={({ pressed }) => [styles.filled, { backgroundColor: j.buttonFill }, pressed && styles.pressed]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonText, { color: j.buttonInk }]}>
              {copy.meetNext}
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
  slate: { borderWidth: 1.5, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 12, gap: 8 },
  arabic: { fontFamily: AR, fontSize: 32, lineHeight: arLine(32), writingDirection: 'rtl', textAlign: 'center' },
  speak: { alignItems: 'center' },
  options: { gap: 8 },
  option: { minHeight: 56, borderWidth: 1.5, borderBottomWidth: 4, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8, justifyContent: 'center' },
  optionText: { fontFamily: font.ui, fontSize: 16, lineHeight: 22 },
  is: { borderWidth: 2.5 },
  other: { opacity: 0.55 },
  filled: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  buttonText: { fontFamily: font.uiSemiBold, fontSize: 16, lineHeight: 22 },
  keyDown: { opacity: 0.85, transform: [{ translateY: 2 }] },
  pressed: { opacity: 0.85 },
});
