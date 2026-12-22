import { StyleSheet, View } from 'react-native';
import type { PictureUse } from './content/pictures';
import { Picture, pictureLabel } from './pictures';

/** How large each size is drawn, as a share of the room given. */
const SCALE = { big: 1, usual: 0.86, small: 0.5 } as const;

/**
 * A picture as a lesson uses it: one or several, near or far, big or small, always inside a square
 * of `size`. Seen as one image, however many are drawn.
 */
export function PictureSpot({ use, size, hidden = false }: { use: PictureUse; size: number; hidden?: boolean }) {
  const count = use.count ?? 1;
  const across = count > 4 ? 3 : count > 1 ? 2 : 1;
  const share = SCALE[use.place === 'far' ? 'small' : (use.size ?? 'usual')];
  return (
    <View
      accessible={!hidden}
      accessibilityRole="image"
      accessibilityLabel={hidden ? undefined : pictureLabel(use.name)}
      style={[styles.spot, { width: size, height: size }, use.place === 'far' && styles.far]}
    >
      {Array.from({ length: count }, (_, i) => (
        <Picture key={i} name={use.name} size={Math.floor((size * share) / across)} hidden />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  spot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', alignContent: 'center' },
  // Something far away stands higher up, as it does in a drawing.
  far: { alignContent: 'flex-start', paddingTop: 4 },
});
