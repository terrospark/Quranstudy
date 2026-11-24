import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import type { MushafStyle } from '../mushafStyles';
import { hudText, isFixedPage } from './zoom';

interface Props {
  /** The zoom to name, or null when the readout is away. */
  zoom: number | null;
  gridLines: number;
  top: number;
  style: MushafStyle;
}

/** A small pill that names the zoom while it changes, and lingers briefly once the fingers lift. */
export function ZoomReadout({ zoom, gridLines, top, style }: Props) {
  if (zoom === null) return null;
  return (
    <View pointerEvents="none" style={[styles.wrap, { top }]}>
      <Animated.View
        entering={FadeIn.duration(140)}
        exiting={FadeOut.duration(260)}
        testID={isFixedPage(zoom) ? 'freeroam-fixed-label' : 'freeroam-zoom-readout'}
        style={[styles.pill, { backgroundColor: style.pill, borderColor: style.pillBorder, shadowColor: style.ink }]}
      >
        <Text style={[styles.text, { color: style.ink }]}>{hudText(zoom, gridLines)}</Text>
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
  text: { fontFamily: 'Inter-SemiBold', fontSize: 13, fontVariant: ['tabular-nums'] },
});
