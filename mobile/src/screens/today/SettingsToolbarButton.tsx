import { Button, Image } from '@expo/ui/swift-ui';
import { accessibilityLabel, buttonBorderShape, buttonStyle, tint } from '@expo/ui/swift-ui/modifiers';
import { copy } from '../../copy';
import { router } from '../../navigation/router';
import { useSettingsClosed } from '../../state/childPhone';
import { useJariya } from '../../theme/theme';
import { liquidGlassAvailable } from '../../ui/native/liquidGlass';
import { settingsHref } from '../../ui/settingsHref';

/**
 * Today's header button as the board draws it: a round button with the sliders symbol; opens Settings
 * (a younger child's own menu on their phone). The symbol is a child because the native button ignores
 * `systemImage` unless it also has a text label.
 */
export function SettingsToolbarButton() {
  const j = useJariya();
  const child = useSettingsClosed();
  return (
    <Button
      onPress={() => router.navigate(settingsHref(child))}
      modifiers={[
        buttonStyle(liquidGlassAvailable() ? 'glass' : 'bordered'),
        buttonBorderShape('circle'),
        tint(j.ink),
        accessibilityLabel(copy.profileAndSettings),
      ]}
    >
      <Image systemName="slider.horizontal.3" size={18} color={j.ink} />
    </Button>
  );
}
