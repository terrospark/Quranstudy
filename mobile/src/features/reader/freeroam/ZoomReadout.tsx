import { StyleSheet, TextInput, View } from 'react-native';
import Animated, { useAnimatedProps, useAnimatedStyle, useDerivedValue } from 'react-native-reanimated';
import { useResolvedFontStyle } from '../../../ui/AccessibleText';
import type { MushafStyle } from '../mushafStyles';
import type { ZoomHud } from './usePinchReflow';
import { hudText } from './zoom';

const AnimatedTextInput = Animated.createAnimatedComponent(TextInput);

interface Props {
  hud: ZoomHud;
  gridLines: number;
  top: number;
  style: MushafStyle;
}

/**
 * A small pill that names the zoom while it changes, and lingers briefly once the fingers lift.
 * Its text and fade are driven on the UI thread from the pinch, so a pinch never re-renders React:
 * the number is a read-only text field whose text is set natively whenever it changes.
 */
export function ZoomReadout({ hud, gridLines, top, style }: Props) {
  const text = useDerivedValue(() => hudText(hud.zoom.value, gridLines));
  const animatedProps = useAnimatedProps(() => ({ text: text.value, defaultValue: text.value }) as object);
  const pillStyle = useAnimatedStyle(() => ({ opacity: hud.opacity.value }));
  const textStyle = useResolvedFontStyle([styles.text, { color: style.ink }]);
  return (
    <View pointerEvents="none" style={[styles.wrap, { top }]}>
      <Animated.View
        testID="freeroam-zoom-readout"
        style={[styles.pill, { backgroundColor: style.pill, borderColor: style.pillBorder, shadowColor: style.ink }, pillStyle]}
      >
        <AnimatedTextInput
          editable={false}
          underlineColorAndroid="transparent"
          importantForAccessibility="no"
          accessibilityElementsHidden
          animatedProps={animatedProps}
          defaultValue={hudText(1, gridLines)}
          style={textStyle}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  pill: {
    minWidth: 76,
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  // Padding zeroed: a text field pads itself on Android, which would make the pill taller than a label.
  text: { fontFamily: 'Inter-SemiBold', fontSize: 13, fontVariant: ['tabular-nums'], padding: 0, textAlign: 'center', minWidth: 44 },
});
