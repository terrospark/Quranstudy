/**
 * Visual choices for the reader settings sheet: each option is drawn the way it will look on the
 * page (a page colour as a small page, a script as its bismillah, Box and Glow on a real word), so
 * people pick by sight instead of by name.
 */
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { haptics } from '../../../haptics';
import { useJariya } from '../../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../../theme/type';
import { Icon } from '../../../ui/icons';

/** One selectable tile: the sample on top, the name under it, a check when chosen. */
export function Tile({
  selected,
  label,
  accessibilityLabel,
  testID,
  onPress,
  face,
  faceBorder,
  children,
  style,
}: {
  selected: boolean;
  label: string;
  accessibilityLabel?: string;
  testID?: string;
  onPress: () => void;
  /** Background of the sample area. */
  face: string;
  faceBorder?: string;
  children: ReactNode;
  style?: object;
}) {
  const j = useJariya();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected }}
      onPress={() => {
        if (selected) return;
        void haptics.select();
        onPress();
      }}
      style={({ pressed }) => [tiles.tile, style, { opacity: pressed ? 0.8 : 1 }]}
    >
      <View
        style={[
          tiles.face,
          {
            backgroundColor: face,
            borderColor: selected ? j.accent : (faceBorder ?? j.outline),
            borderWidth: selected ? 2 : 1,
          },
        ]}
      >
        {children}
        {selected && (
          <View style={[tiles.check, { backgroundColor: j.buttonFill }]}>
            <Icon name="check" color={j.buttonInk} size={12} />
          </View>
        )}
      </View>
      <Text
        accessibilityElementsHidden
        importantForAccessibility="no"
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        numberOfLines={1}
        style={[tiles.caption, { color: selected ? j.ink : j.muted, fontFamily: selected ? font.uiSemiBold : font.ui }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** A row or grid of tiles announced as one choice. */
export function TileGroup({ label, columns, children }: { label: string; columns?: number; children: ReactNode }) {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={[tiles.group, columns ? tiles.grid : null]}
    >
      {children}
    </View>
  );
}

/** The width of a tile in a grid of `columns`, as a percentage that leaves room for the gaps. */
export function columnWidth(columns: number): object {
  // A basis, not a width: the tile's own `flex: 1` sets a basis of 0, which beats a width on the web.
  return { flexGrow: 0, flexShrink: 0, flexBasis: `${(100 - (columns - 1) * 3) / columns}%` };
}

export const tiles = StyleSheet.create({
  group: { flexDirection: 'row', gap: 8 },
  grid: { flexWrap: 'wrap', rowGap: 10, columnGap: '3%' },
  tile: { flex: 1, gap: 6, alignItems: 'stretch' },
  face: {
    minHeight: 56,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    paddingHorizontal: 6,
  },
  check: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  caption: { fontSize: 12, textAlign: 'center' },
});
