import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { AccountSection } from '../../src/features/account/AccountSection';
import { supabase } from '../../src/api/supabase';
import type { Appearance, Family } from '../../src/theme/palettes';
import { useThemeSettings } from '../../src/theme/settings';
import { useJariya } from '../../src/theme/theme';
import { copy } from '../../src/copy';
import { SfSymbol } from '../../src/ui/native/Symbol';
import { SettingsGroup, SettingsRow } from '../../src/ui/SettingsGroup';
import { LargeTitle } from '../../src/ui/LargeTitle';
import { useNowPlayingInset } from '../../src/ui/NowPlaying';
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

function confirmSignOut() {
  Alert.alert('Sign out?', 'You’ll need your email and password to sign in again.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Sign out', style: 'destructive', onPress: () => void supabase.auth.signOut() },
  ]);
}

export default function Settings() {
  const j = useJariya();
  const nowPlayingInset = useNowPlayingInset();
  const { family, appearance, reduceGlass, setFamily, setAppearance, setReduceGlass } = useThemeSettings();

  return (
    <LargeTitle title="Settings" bottomInset={nowPlayingInset}>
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
        <AccountSection />
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={confirmSignOut}
        style={[styles.signOut, { borderColor: j.outline }]}
      >
        <Text style={[styles.signOutText, { color: j.error }]}>Sign out</Text>
      </Pressable>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  groups: { gap: 22 },
  control: { paddingBottom: 12 },
  signOut: { marginHorizontal: 20, marginTop: 20, minHeight: 48, borderWidth: 1, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  signOutText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
});
