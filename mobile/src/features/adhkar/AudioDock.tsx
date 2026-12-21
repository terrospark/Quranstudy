import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { radius, size as fontSize, space } from '../../theme/scale';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as typeTokens } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon, type IconName } from '../../ui/icons';

/** What the recording of the dhikr on the page is doing. */
export type DockState = 'idle' | 'loading' | 'playing' | 'failed';

/**
 * The state of the dock from the voice's own: loading while this dhikr is the one asked for and
 * its voice is not yet heard, unless it already failed; failed after its recording would not play.
 */
export function dockState(voice: { current: number | null; sounding: boolean; failed: number | null }, id: number): DockState {
  if (voice.failed === id) return 'failed';
  if (voice.current !== id) return 'idle';
  return voice.sounding ? 'playing' : 'loading';
}

interface Props {
  state: DockState;
  /** This dhikr has a recording to listen to. */
  hasTrack: boolean;
  /** More than one dhikr here has a recording, so the chapter can be read through. */
  canPlayAll: boolean;
  /** A whole chapter is being read, one dhikr after another. */
  reading: boolean;
  onListen(): void;
  onPlayAll(): void;
}

/**
 * The slim bar above the counter that plays the recordings: Listen for the dhikr on the page and
 * Play all for the chapter from here. It sits outside the page's scroll, so it never moves with
 * the text. Nothing at all when the page has no recording and the chapter cannot be read through.
 */
export function AudioDock({ state, hasTrack, canPlayAll, reading, onListen, onPlayAll }: Props) {
  const j = useJariya();
  if (!hasTrack && !canPlayAll) return null;
  const listening = state === 'playing' || state === 'loading';
  return (
    <View testID="adhkar-audio-dock" style={[styles.dock, { borderTopColor: j.glassEdge }]}>
      {hasTrack && state === 'failed' ? (
        <Pressable
          testID="adhkar-audio-retry"
          accessibilityRole="button"
          accessibilityLabel={copy.adhkar.audioRetry}
          accessibilityLiveRegion="polite"
          onPress={onListen}
          style={({ pressed }) => [styles.button, styles.withIcon, { borderColor: j.cardBorder }, pressed && styles.pressed]}
        >
          <Icon name="play" color={j.soft} size={16} />
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, { color: j.soft }]}>
            {copy.adhkar.audioRetry}
          </Text>
        </Pressable>
      ) : hasTrack ? (
        <DockButton
          testID="adhkar-listen"
          icon={state === 'playing' ? 'pause' : 'play'}
          busy={state === 'loading'}
          label={state === 'loading' ? `${copy.adhkar.loading}…` : state === 'playing' ? copy.adhkar.audioPause : copy.adhkar.listen}
          selected={listening}
          onPress={onListen}
        />
      ) : null}
      {canPlayAll ? (
        <DockButton
          testID="adhkar-play-all"
          icon={reading ? 'stop' : 'sound'}
          label={reading ? copy.adhkar.playAllStop : copy.adhkar.playAll}
          selected={reading}
          onPress={onPlayAll}
        />
      ) : null}
    </View>
  );
}

function DockButton({ label, onPress, selected, icon, busy, testID }: { label: string; onPress: () => void; selected: boolean; icon: IconName; busy?: boolean; testID: string }) {
  const j = useJariya();
  const ink = selected ? j.tintInk : j.soft;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, busy: busy ?? false }}
      onPress={onPress}
      style={({ pressed }) => [styles.button, styles.withIcon, { borderColor: j.cardBorder, backgroundColor: selected ? j.tintFill : 'transparent' }, pressed && styles.pressed]}
    >
      {busy ? <ActivityIndicator testID="adhkar-audio-loading" size="small" color={ink} /> : <Icon name={icon} color={ink} size={16} />}
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, { color: ink }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Row order follows the interface's direction: Listen first, from the start edge.
  dock: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, paddingHorizontal: space.md, paddingVertical: space.xs, borderTopWidth: StyleSheet.hairlineWidth },
  button: { minHeight: 44, paddingHorizontal: space.lg, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  withIcon: { flexDirection: 'row', gap: space.xs },
  label: { fontFamily: typeTokens.uiMedium, fontSize: fontSize.footnote, lineHeight: 18 },
  pressed: { opacity: 0.72 },
});
