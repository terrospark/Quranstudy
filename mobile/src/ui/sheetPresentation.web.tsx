import { router } from '../navigation/router';
import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../copy';
import type { Jariya } from '../theme/palettes';
import { useJariya } from '../theme/theme';
import { Icon } from './icons';
import { radius } from '../theme/scale';

/**
 * Web: a form sheet can't be swiped away in a browser, so it opens as a page with a Close button.
 * Opened from a link with nothing behind it, Close goes to the home screen.
 */
export function sheetPresentation(j: Jariya) {
  return {
    presentation: 'card' as const,
    sheetAllowedDetents: [0.5, 1],
    headerShown: true,
    header: () => <SheetCloseBar />,
    contentStyle: { backgroundColor: j.bg },
  };
}

export function closeSheet(): void {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

function SheetCloseBar() {
  const j = useJariya();
  return (
    <View style={[styles.bar, { backgroundColor: j.bg }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.readerClose}
        onPress={closeSheet}
        style={({ pressed }) => [styles.close, pressed && { backgroundColor: j.card }]}
      >
        <Icon name="close" color={j.ink} size={20} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { height: 52, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center' },
  close: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
