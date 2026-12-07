import { Button, HStack, Image, Text } from '@expo/ui/swift-ui';
import { accessibilityLabel, buttonStyle, foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { AccessibleText } from '../../../ui/AccessibleText';
import { Icon } from '../../../ui/icons';
import { swiftFont } from '../../../ui/swift';
import { swiftUIScreens } from '../../../ui/swift/available';
import type { ChromePalette } from './chromePalette';
import { GlassHost } from './GlassHost';

interface Props {
  /** The Recited ayah, as "2:5". */
  verseKey: string;
  /** Which way it lies from what is on screen. */
  direction: 'up' | 'down';
  palette: ChromePalette;
  /** Distance from the bottom of the screen. */
  bottom: number;
  onPress: () => void;
}

const HEIGHT = 40;

/**
 * Shown while the Recited ayah is off screen: names it, points the way, and takes the page back to it.
 * It wears the same stained glass as the header and bar.
 */
export function ReturnPill({ verseKey, direction, palette, bottom, onPress }: Props) {
  const label = `Return to ${verseKey}`;
  const a11y = `Return to playing ayah ${verseKey}`;
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom }]} testID="freeroam-return-pill">
      <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(160)}>
        {swiftUIScreens() ? (
          <GlassHost height={HEIGHT} radius={HEIGHT / 2} tint={palette.strip} scheme={palette.scheme} revealed hiddenOffset={0}>
            <Button onPress={onPress} modifiers={[buttonStyle('plain'), accessibilityLabel(a11y)]}>
              <HStack spacing={6}>
                <Image systemName={direction === 'up' ? 'arrow.up' : 'arrow.down'} size={13} color={palette.ink} />
                <Text modifiers={[swiftFont('uiSemiBold', 14), foregroundStyle(palette.ink)]}>{label}</Text>
              </HStack>
            </Button>
          </GlassHost>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={a11y}
            onPress={onPress}
            style={[styles.pill, { backgroundColor: palette.strip, shadowColor: '#000' }]}
          >
            <View style={{ transform: [{ rotate: direction === 'up' ? '-90deg' : '90deg' }] }}>
              <Icon name="chevron" mirror={false} size={14} color={palette.ink} />
            </View>
            <AccessibleText style={[styles.text, { color: palette.ink }]}>{label}</AccessibleText>
          </Pressable>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: HEIGHT,
    paddingHorizontal: 18,
    borderRadius: HEIGHT / 2,
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  text: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
});
