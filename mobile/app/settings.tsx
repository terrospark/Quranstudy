import { swiftUIScreens } from '../src/ui/swift/available';
import { SettingsSwift } from '../src/screens/settings/SettingsSwift';
import { SettingsNative } from './(tabs)/settings';

export default function Settings() {
  return swiftUIScreens() ? <SettingsSwift /> : <SettingsNative />;
}
