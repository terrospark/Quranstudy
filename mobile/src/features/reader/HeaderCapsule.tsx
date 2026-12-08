import { Pressable, StyleSheet } from 'react-native';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Glass } from '../../ui/Glass';
import { Slide } from './freeroam/Slide';

interface Props {
  /** The top bar is folded away, so the capsule stands in for it. */
  shown: boolean;
  /** What the capsule names: the surah, and the page on the Mushaf. */
  label: string;
  /** Where its top sits: just under the status bar's place. */
  top: number;
  onPress: () => void;
}

/** The top bar folded into a small glass capsule; a tap opens the bar (and the dock) again. */
export function HeaderCapsule({ shown, label, top, onPress }: Props) {
  const j = useJariya();
  return (
    <Slide shown={shown} offset={-(top + 60)} style={[styles.row, { top }]}>
      <Glass kind="chrome" strength="bar" backing={0.72} radius={18}>
        <Pressable
          testID="reader-header-capsule"
          accessibilityRole="button"
          accessibilityLabel={`${label}, ${copy.readerShowToolbar}`}
          accessibilityElementsHidden={!shown}
          importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
          onPress={onPress}
          hitSlop={8}
          style={({ pressed }) => [styles.capsule, pressed && styles.pressed]}
        >
          <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[styles.text, { color: j.ink }]}>
            {label}
          </Text>
        </Pressable>
      </Glass>
    </Slide>
  );
}

const styles = StyleSheet.create({
  row: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 4 },
  capsule: { minHeight: 36, maxWidth: 280, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  text: { fontFamily: font.uiSemiBold, fontSize: 14 },
  pressed: { opacity: 0.6 },
});
