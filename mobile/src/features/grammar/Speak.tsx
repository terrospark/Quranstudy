import { useEffect } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { Icon } from '../../ui/icons';
import { speak, warm } from './speak';
import { clipFor } from './voice';

/** Loads the clips of these lines as soon as they are on screen, so a tap plays at once. */
export function useWarm(...texts: readonly (string | undefined)[]): void {
  const key = texts.join('\n');
  useEffect(() => {
    for (const t of key.split('\n')) {
      const clip = clipFor(t);
      if (clip !== null) warm(clip);
    }
  }, [key]);
}

/** A round speaker that reads one line of teaching Arabic. Not drawn when the line has no clip. */
export function SpeakButton({ text, testID, size = 40 }: { text: string | undefined; testID: string; size?: number }) {
  const j = useJariya();
  const clip = clipFor(text);
  useWarm(text);
  if (clip === null) return null;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={copy.voiceListen}
      hitSlop={8}
      onPress={() => {
        void haptics.select();
        speak(clip);
      }}
      style={({ pressed }) => [
        styles.button,
        { width: size, height: size, borderRadius: size / 2, borderColor: withAlpha(j.gold, 0.55), backgroundColor: j.bg },
        pressed && { backgroundColor: withAlpha(j.gold, 0.18) },
      ]}
    >
      <Icon name="sound" size={Math.round(size * 0.5)} color={j.goldText} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
});
