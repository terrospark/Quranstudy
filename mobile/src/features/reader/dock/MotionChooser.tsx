import { useContext } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { haptics } from '../../../haptics';
import { useJariya } from '../../../theme/theme';
import { type as font } from '../../../theme/type';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { Glass } from '../../../ui/Glass';
import { Icon, type IconName } from '../../../ui/icons';
import { dockText } from '../text/dock';
import { SCRIM } from './parts';
import type { DockMotion } from './types';

export interface MotionChooserProps {
  visible: boolean;
  /** The highlighted choice. The caller holds it; the board starts on 'pages'. */
  value: DockMotion;
  onChange: (motion: DockMotion) => void;
  /** "Start reading": the caller saves `value` as the default and hides the chooser. */
  onStart: () => void;
  testID?: string;
}

function Option({
  title,
  body,
  icon,
  on,
  onPress,
  testID,
}: {
  title: string;
  body: string;
  icon: IconName;
  on: boolean;
  onPress: () => void;
  testID: string;
}) {
  const j = useJariya();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityLabel={title}
      accessibilityHint={body}
      accessibilityState={{ selected: on }}
      onPress={() => {
        void haptics.select();
        onPress();
      }}
      style={({ pressed }) => [
        styles.option,
        on ? { borderColor: j.accent, backgroundColor: j.tintFill, borderWidth: 2, padding: 13 } : { borderColor: j.cardBorder },
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.tile, { backgroundColor: j.buttonFill }]}>
        <Icon name={icon} color={j.buttonInk} size={26} mirror={false} />
      </View>
      <View style={styles.optionText}>
        <Text style={[styles.optionTitle, { color: j.ink }]}>{title}</Text>
        <Text style={[styles.optionBody, { color: j.muted }]}>{body}</Text>
      </View>
    </Pressable>
  );
}

/** The first-run chooser: "Turn pages" or "Scroll freely", then "Start reading". */
export function MotionChooser({ visible, value, onChange, onStart, testID = 'motion-chooser' }: MotionChooserProps) {
  const j = useJariya();
  const insets = useContext(SafeAreaInsetsContext);
  if (!visible) return null;
  return (
    <View style={[StyleSheet.absoluteFill, styles.scrim, { paddingTop: Math.max(12, (insets?.top ?? 0) + 8), paddingBottom: Math.max(12, (insets?.bottom ?? 0) + 8) }]} testID={testID}>
      {/* Mostly solid: bare glass over the cream page turns grey and the muted text drops below 2:1. */}
      <Glass kind="chrome" strength="sheet" radius={32} backing={0.92} style={styles.sheet}>
        <View accessibilityViewIsModal style={styles.body}>
          <View style={styles.intro}>
            <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
              {dockText.chooserTitle}
            </Text>
            <Text style={[styles.lead, { color: j.muted }]}>{dockText.chooserBody}</Text>
          </View>
          {/* On a phone held sideways, or in very large text, the sheet is taller than the glass:
              the question stays, and the choices and the button scroll under it. */}
          <ScrollView testID="motion-chooser-scroll" style={styles.shrink} contentContainerStyle={styles.choices} alwaysBounceVertical={false}>
            <View accessibilityRole="radiogroup" accessibilityLabel={dockText.chooserTitle} style={styles.options}>
              <Option
                testID="motion-pages"
                title={dockText.turnPages}
                body={dockText.turnPagesBody}
                icon="book"
                on={value === 'pages'}
                onPress={() => onChange('pages')}
              />
              <Option
                testID="motion-scroll"
                title={dockText.scrollFreely}
                body={dockText.scrollFreelyBody}
                icon="layout"
                on={value === 'scroll'}
                onPress={() => onChange('scroll')}
              />
            </View>
            <Pressable
              testID="motion-start"
              accessibilityRole="button"
              accessibilityLabel={dockText.start}
              onPress={() => {
                void haptics.tick();
                onStart();
              }}
              style={({ pressed }) => [styles.start, { backgroundColor: j.buttonFill }, pressed && styles.pressed]}
            >
              <Text maxFontSizeMultiplier={1.4} style={[styles.startText, { color: j.buttonInk }]}>
                {dockText.start}
              </Text>
            </Pressable>
            <Text style={[styles.foot, { color: j.muted }]}>{dockText.chooserFoot}</Text>
          </ScrollView>
        </View>
      </Glass>
    </View>
  );
}

const styles = StyleSheet.create({
  // Above the dock (zIndex 5), which otherwise covers "Start reading".
  scrim: { backgroundColor: SCRIM, justifyContent: 'flex-end', padding: 12, zIndex: 20, elevation: 20 },
  sheet: { width: '100%', maxWidth: 520, alignSelf: 'center', borderRadius: 32, flexShrink: 1 },
  body: { paddingTop: 22, paddingHorizontal: 16, gap: 12, flexShrink: 1 },
  shrink: { flexGrow: 0, flexShrink: 1 },
  // The sheet's bottom padding scrolls, so the last line is never cut by the round corners.
  choices: { gap: 12, paddingBottom: 16 },
  intro: { paddingHorizontal: 4, gap: 6 },
  title: { fontFamily: font.uiSemiBold, fontSize: 22, fontWeight: '700', letterSpacing: -0.22 },
  lead: { fontFamily: font.ui, fontSize: 14, lineHeight: 20 },
  options: { gap: 12 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 20, borderWidth: 1, minHeight: 80 },
  tile: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  optionText: { flex: 1, gap: 2 },
  optionTitle: { fontFamily: font.uiSemiBold, fontSize: 16, fontWeight: '700' },
  optionBody: { fontFamily: font.ui, fontSize: 13, lineHeight: 18 },
  start: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  startText: { fontFamily: font.uiSemiBold, fontSize: 16, fontWeight: '700' },
  foot: { fontFamily: font.ui, fontSize: 12, textAlign: 'center' },
  pressed: { opacity: 0.7 },
});
