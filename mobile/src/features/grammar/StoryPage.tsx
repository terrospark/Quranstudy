import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useAnnounce } from '../../ui/a11y';
import { quranLtr } from '../../ui/quranDirection';
import { AR, arLine } from './arabicFace';
import { SpeakButton, useWarm } from './Speak';
import { storyBefore, storyOf, type StoryLine } from './story';

/**
 * The rung's two lines of the family story (ADR 0029). The Arabic is read first and the meaning
 * comes on a tap, so the Learner reads rather than matches. Earlier lines can be opened to read the
 * story again from its start. Nothing is asked, marked or counted.
 */
export function StoryPage({ waypointId }: { waypointId: string }) {
  const j = useJariya();
  const [open, setOpen] = useState(false);
  const lines = storyOf(waypointId) ?? [];
  const before = storyBefore(waypointId);
  useWarm(...lines.map((l) => l.ar));
  return (
    <View testID="chapter-story" style={styles.gap}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
        {copy.storyTitle}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
        {copy.storyHint}
      </Text>
      {before.length > 0 ? (
        <Pressable
          testID="story-so-far"
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen(!open)}
          style={({ pressed }) => [styles.outline, { borderColor: j.cardBorder }, pressed && styles.pressed]}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonText, { color: j.ink }]}>
            {open ? copy.storyHide : copy.storySoFar}
          </Text>
        </Pressable>
      ) : null}
      {open ? (
        <View testID="story-before" style={styles.before}>
          {before.map((l, i) => (
            <Line key={l.ar} line={l} id={`before-${i}`} />
          ))}
        </View>
      ) : null}
      {lines.map((l, i) => (
        <Line key={l.ar} line={l} id={`${i}`} fresh />
      ))}
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
        {copy.storyNotReviewed}
      </Text>
    </View>
  );
}

function Line({ line, id, fresh = false }: { line: StoryLine; id: string; fresh?: boolean }) {
  const j = useJariya();
  const [shown, setShown] = useState(false);
  useAnnounce(shown ? line.en : null);
  return (
    <View style={[styles.line, { borderColor: fresh ? j.gold : j.cardBorder, backgroundColor: j.bg }]}>
      <View style={styles.row}>
        <Text testID={`story-line-${id}`} maxFontSizeMultiplier={1.4} style={[fresh ? styles.ar : styles.arBefore, { color: j.ink }]}>
          {line.ar}
        </Text>
        <SpeakButton text={line.ar} testID={`story-hear-${id}`} />
      </View>
      {shown ? (
        <Text
          testID={`story-meaning-${id}`}
          accessibilityLiveRegion="polite"
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          style={[styles.body, { color: j.ink }]}
        >
          {line.en}
        </Text>
      ) : (
        <Pressable
          testID={`story-show-${id}`}
          accessibilityRole="button"
          onPress={() => {
            void haptics.select();
            setShown(true);
          }}
          style={({ pressed }) => [styles.show, pressed && styles.pressed]}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonText, { color: j.goldText }]}>
            {copy.quranWordShow}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 14 },
  before: { gap: 10 },
  title: { fontFamily: font.display, fontSize: 20, lineHeight: 26 },
  small: { fontFamily: font.ui, fontSize: 13, lineHeight: 19 },
  body: { fontFamily: font.ui, fontSize: 16, lineHeight: 23 },
  line: { borderWidth: 1.5, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 8, gap: 4 },
  row: { ...quranLtr, flexDirection: 'row-reverse', alignItems: 'center', gap: 10 },
  ar: { flex: 1, fontFamily: AR, fontSize: 29, lineHeight: arLine(29), textAlign: 'right', writingDirection: 'rtl' },
  arBefore: { flex: 1, fontFamily: AR, fontSize: 23, lineHeight: arLine(23), textAlign: 'right', writingDirection: 'rtl' },
  show: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  outline: { minHeight: 48, borderRadius: 24, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  buttonText: { fontFamily: font.uiSemiBold, fontSize: 15, lineHeight: 21 },
  pressed: { opacity: 0.85 },
});
