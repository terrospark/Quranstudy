import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { blend, withAlpha } from '../../theme/contrast';
import type { Jariya } from '../../theme/palettes';
import { useJariya } from '../../theme/theme';
import { starPath } from '../adhkar/ornament';
import type { PictureUse } from './content/pictures';
import { PictureSpot } from './PictureSpot';
import { ROUTE } from './route';

export type Hue = 0 | 1 | 2 | 3;

/** A step keeps one colour wherever it is met: on the shelf, on the ladder, on its cover and at its end. */
export const hueOf = (waypointId: string): Hue => (Math.max(0, ROUTE.findIndex((w) => w.id === waypointId)) % 4) as Hue;

/** The colours of a stage, mixed from the theme's own so every family, light or dark, keeps its look. */
export function stageColours(j: Jariya, hue: Hue) {
  const solid = [j.gold, j.tealGraphic, j.accent, j.flame][hue];
  return {
    solid,
    plate: blend(withAlpha(solid, 0.24), j.card),
    wash: blend(withAlpha(solid, 0.1), j.card),
    edge: withAlpha(solid, 0.5),
  };
}

/**
 * A lesson picture standing on an eight-point star, taller than the star so it steps out of it.
 * Under Increase Contrast the star is only an outline.
 */
export function StarStage({ use, size, hue, hidden = false }: { use: PictureUse; size: number; hue: Hue; hidden?: boolean }) {
  const j = useJariya();
  const c = stageColours(j, hue);
  const mid = size / 2;
  const plain = j.highContrast;
  return (
    <View style={{ width: size, height: size }}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Svg width={size} height={size}>
          <Path d={starPath(mid, mid, mid - 1)} fill={plain ? j.card : c.plate} stroke={plain ? j.outline : c.edge} strokeWidth={size > 100 ? 1.5 : 1} />
          {size > 100 && !plain ? <Path d={starPath(mid, mid, mid * 0.84)} fill="none" stroke={c.edge} strokeWidth={1} /> : null}
        </Svg>
      </View>
      <View style={{ marginTop: -size * 0.05, alignItems: 'center' }}>
        <PictureSpot use={use} size={size} hidden={hidden} />
      </View>
    </View>
  );
}
