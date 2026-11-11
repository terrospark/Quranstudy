import { router } from 'expo-router';
import { StyleSheet, Switch, View } from 'react-native';
import type { Appearance, Family } from '../../src/theme/palettes';
import { useThemeSettings } from '../../src/theme/settings';
import { useJariya } from '../../src/theme/theme';
import { copy } from '../../src/copy';
import { SfSymbol } from '../../src/ui/native/Symbol';
import { SettingsGroup, SettingsRow } from '../../src/ui/SettingsGroup';
import { LargeTitle } from '../../src/ui/LargeTitle';
import { useTabContentInset } from '../../src/ui/NowPlaying';
import { SegmentedControl } from '../../src/ui/native/SegmentedControl';

const FAMILIES: readonly { value: Family; label: string }[] = [
  { value: 'noor', label: 'Noor' },
  { value: 'nightGold', label: 'Night & Gold' },
  { value: 'sand', label: 'Sand' },
];
const APPEARANCES: readonly { value: Appearance; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export default function Settings() {
  const j = useJariya();
  const contentInset = useTabContentInset();
  const { family, appearance, reduceGlass, setFamily, setAppearance, setReduceGlass } = useThemeSettings();

  return (
    <LargeTitle title="Settings" bottomInset={contentInset}>
      <View style={styles.groups}>
        <SettingsGroup title={copy.settingsAppearance}>
          <View>
            <SettingsRow icon={<SfSymbol name="palette" color={j.accent} size={20} />} label={copy.settingsTheme} />
            <View style={styles.control}>
              <SegmentedControl label={copy.settingsTheme} hideLabel options={FAMILIES} value={family} onChange={setFamily} />
            </View>
          </View>
          <View>
            <SettingsRow icon={<SfSymbol name="mode" color={j.accent} size={20} />} label={copy.settingsMode} />
            <View style={styles.control}>
              <SegmentedControl label={copy.settingsMode} hideLabel options={APPEARANCES} value={appearance} onChange={setAppearance} />
            </View>
          </View>
          <SettingsRow
            icon={<SfSymbol name="glass" color={j.accent} size={20} />}
            label={copy.settingsReduceGlass}
            hint={copy.settingsReduceGlassHint}
            trailing={
              <Switch
                accessibilityLabel={copy.settingsReduceGlass}
                value={reduceGlass}
                onValueChange={setReduceGlass}
                trackColor={{ true: j.accent, false: j.ringTrack }}
              />
            }
          />
        </SettingsGroup>
        <SettingsGroup title={copy.settingsProfileGroup}>
          <SettingsRow
            icon={<SfSymbol name="person" color={j.accent} size={20} />}
            label={copy.settingsProfile}
            hint={copy.settingsProfileHint}
            onPress={() => router.push('/account/profile')}
          />
          <SettingsRow
            icon={<SfSymbol name="profiles" color={j.accent} size={20} />}
            label={copy.settingsFamily}
            onPress={() => router.navigate('/family')}
          />
        </SettingsGroup>
      </View>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  groups: { gap: 22 },
  control: { paddingBottom: 12 },
});
