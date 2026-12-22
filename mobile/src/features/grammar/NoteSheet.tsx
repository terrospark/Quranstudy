import { useRef, type ComponentRef } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { copy } from '../../copy';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { AR, arLine } from './arabicFace';
import { TeachText, arabicDigits } from './ChapterPages';
import { chapterFor } from './chapters';

/**
 * "Points to remember" (ADR 0030): every idea of the rung together, as the readers close a lesson.
 * The page near the end and the sheet opened from any page before it are this one component, so they
 * can never say different things. `focus` marks the idea a question sent the Learner to.
 */
export function NoteBody({ waypointId, focus = null, onPlace }: { waypointId: string; focus?: number | null; /** Told where the marked idea sits, down from the top of the note. */ onPlace?: (y: number) => void }) {
  const j = useJariya();
  const teach = chapterFor(waypointId)?.teach ?? [];
  return (
    <View testID="chapter-note" style={styles.note}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
        {copy.noteTitle}
      </Text>
      {teach.map((text, n) => {
        const on = n === focus;
        return (
          <View
            key={n}
            testID={on ? 'note-focus' : `note-idea-${n}`}
            onLayout={on && onPlace ? (e) => onPlace(e.nativeEvent.layout.y) : undefined}
            style={[styles.idea, { borderColor: on ? j.gold : withAlpha(j.gold, 0.28) }, on && { borderWidth: 2, backgroundColor: withAlpha(j.gold, 0.1) }]}
          >
            {teach.length > 1 ? (
              <Text accessible={false} importantForAccessibility="no-hide-descendants" maxFontSizeMultiplier={1.4} style={[styles.numeral, { color: j.goldText }]}>
                {arabicDigits(n + 1)}
              </Text>
            ) : null}
            <TeachText text={text} />
          </View>
        );
      })}
    </View>
  );
}

/** The note over the page the Learner is on, which stays exactly as it was underneath. */
export function NoteSheet({ waypointId, focus, onClose }: { waypointId: string; focus: number | null; onClose: () => void }) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={onClose}
      supportedOrientations={['portrait', 'portrait-upside-down', 'landscape', 'landscape-left', 'landscape-right']}
    >
      <View style={styles.over}>
        <Pressable testID="note-scrim" accessible={false} importantForAccessibility="no" onPress={onClose} style={styles.scrim} />
        <View testID="note-sheet" accessibilityViewIsModal style={[styles.sheet, { backgroundColor: j.sheet, borderColor: j.cardBorder, marginLeft: insets.left, marginRight: insets.right }]}>
          <Pressable testID="note-close" accessibilityRole="button" onPress={onClose} style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
            <Icon name="close" size={18} color={j.ink} />
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.closeText, { color: j.ink }]}>
              {copy.noteClose}
            </Text>
          </Pressable>
          <ScrollView ref={scroll} contentContainerStyle={[styles.inside, { paddingBottom: insets.bottom + 20 }]}>
            <NoteBody waypointId={waypointId} focus={focus} onPlace={(y) => scroll.current?.scrollTo({ y: Math.max(0, y - 8), animated: false })} />
            <Text testID="note-not-quran" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.tag, { color: j.soft }]}>
              {`${copy.chapterNotQuran}. ${copy.voiceAiNote}`}
            </Text>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  note: { gap: 12, width: '100%', maxWidth: 640, alignSelf: 'center' },
  title: { fontFamily: font.display, fontSize: 20, lineHeight: 26 },
  idea: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 12, paddingTop: 4, paddingBottom: 10 },
  numeral: { fontFamily: AR, fontSize: 24, lineHeight: arLine(24), marginBottom: -8 },
  over: { flex: 1, justifyContent: 'flex-end' },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { maxHeight: '88%', borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  close: { alignSelf: 'flex-end', minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18 },
  closeText: { fontFamily: font.uiSemiBold, fontSize: 15, lineHeight: 21 },
  inside: { paddingHorizontal: 16, gap: 14 },
  tag: { fontFamily: font.ui, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  pressed: { opacity: 0.85 },
});
