import type { ReactNode, Ref } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { haptics } from '../../../haptics';
import { type as font } from '../../../theme/type';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { Icon, type IconName } from '../../../ui/icons';
import type { GuideNode } from '../guide/targets';
import { dockText } from '../text/dock';
import type { DockPlayState } from './types';
import { useDockTone } from './tone';

/** The board's scrim behind a sheet. There is no theme token for it. */
export const SCRIM = 'rgba(0,0,0,0.32)';

export const playLabel = (state: DockPlayState) =>
  state === 'loading' ? dockText.loading : state === 'playing' ? dockText.pause : dockText.play;

interface DockItemProps {
  label: string;
  /** Spoken name when it differs from the caption. */
  a11yLabel?: string;
  icon?: IconName;
  /** Drawn in place of an icon: the "Aa" glyph. */
  glyph?: string;
  on?: boolean;
  /** Announce as a switch-like button (selected) or a disclosure (expanded). Omit for a plain button. */
  state?: 'selected' | 'expanded';
  onPress: () => void;
  /** Rail cells are 56 square with a 10pt caption; dock cells stretch, 60 tall, 11pt. */
  rail?: boolean;
  testID?: string;
  /** Lets the reader's first-use guide find and light up this control. */
  targetRef?: Ref<GuideNode>;
}

/** One captioned control of the dock or the rail. */
export function DockItem({ label, a11yLabel, icon, glyph, on, state, onPress, rail, testID, targetRef }: DockItemProps) {
  const t = useDockTone();
  const ink = on ? t.accent : t.muted;
  return (
    <Pressable
      ref={targetRef}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel ?? label}
      accessibilityState={state === 'expanded' ? { expanded: !!on } : state === 'selected' ? { selected: !!on } : undefined}
      onPress={() => {
        void haptics.tick();
        onPress();
      }}
      style={({ pressed }) => [rail ? styles.railItem : styles.item, on && { backgroundColor: t.activeFill }, pressed && styles.pressed]}
    >
      {glyph ? (
        <Text allowFontScaling={false} style={[styles.glyph, { color: ink }]}>
          {glyph}
        </Text>
      ) : icon ? (
        <Icon name={icon} color={ink} size={24} mirror={false} />
      ) : null}
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.2}
        style={[styles.caption, rail && styles.railCaption, { color: ink }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

interface PlayButtonProps {
  state: DockPlayState;
  onPress: () => void;
  disabled?: boolean;
  /** 60 in the dock, 56 on the rail. */
  size: number;
  style?: StyleProp<ViewStyle>;
  /** Lets the reader's first-use guide find and light up this control. */
  targetRef?: Ref<GuideNode>;
}

/** The filled round Play / Pause; a spinner while the recitation loads. */
export function PlayButton({ state, onPress, disabled, size, style, targetRef }: PlayButtonProps) {
  const j = useDockTone();
  const busy = state === 'loading';
  return (
    <Pressable
      ref={targetRef}
      testID="dock-play"
      accessibilityRole="button"
      accessibilityLabel={playLabel(state)}
      accessibilityState={{ disabled: !!disabled, busy }}
      disabled={disabled}
      onPress={() => {
        void haptics.tick();
        onPress();
      }}
      style={({ pressed }) => [
        styles.play,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: j.buttonFill },
        disabled && styles.disabled,
        pressed && styles.pressed,
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator testID="dock-play-loading" color={j.buttonInk} />
      ) : (
        <Icon
          name={state === 'playing' ? 'pause' : 'play'}
          color={j.buttonInk}
          size={size >= 60 ? 24 : 20}
          mirror={false}
        />
      )}
    </Pressable>
  );
}

/** Keeps hidden chrome mounted but out of reach of touch and of the screen reader. */
export function Reveal({ revealed, style, children }: { revealed: boolean; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <View
      pointerEvents={revealed ? 'box-none' : 'none'}
      accessibilityElementsHidden={!revealed}
      importantForAccessibility={revealed ? 'auto' : 'no-hide-descendants'}
      style={[style, !revealed && styles.hidden]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  item: { flex: 1, minWidth: 44, height: 60, alignItems: 'center', justifyContent: 'center', gap: 3, borderRadius: 18 },
  railItem: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: 18 },
  caption: { fontFamily: font.uiSemiBold, fontSize: 12 },
  railCaption: { fontSize: 11 },
  glyph: { fontFamily: font.uiSemiBold, fontSize: 18, lineHeight: 24, fontWeight: '700' },
  play: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6, transform: [{ scale: 0.94 }] },
  disabled: { opacity: 0.5 },
  hidden: { opacity: 0 },
});
