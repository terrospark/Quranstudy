import { router } from '../../src/navigation/router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { confirmSignOut } from '../../src/platform/confirmSignOut';
import { copy } from '../../src/copy';
import { AccountSection } from '../../src/features/account/AccountSection';
import { useJariya } from '../../src/theme/theme';
import { type as font } from '../../src/theme/type';
import { LargeTitle } from '../../src/ui/LargeTitle';
import { BackButton } from '../../src/ui/BackButton';

// A stack screen above the tabs, opened from Settings → Profile.
const leave = () => (router.canGoBack() ? router.back() : router.replace('/settings'));

/** The account tools (download, consent, delete) and Sign out. */
export default function Profile() {
  const j = useJariya();
  return (
    <LargeTitle
      title={copy.settingsProfile}
      top={
        <BackButton onPress={leave} />
      }
    >
      <View style={styles.groups}>
        <AccountSection />
      </View>
      <Pressable accessibilityRole="button" onPress={confirmSignOut} style={[styles.signOut, { borderColor: j.outline }]}>
        <Text style={[styles.signOutText, { color: j.error }]}>Sign out</Text>
      </Pressable>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  groups: { gap: 24, paddingTop: 4 },
  signOut: {
    marginTop: 28,
    marginHorizontal: 20,
    marginBottom: 24,
    minHeight: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOutText: { fontFamily: font.uiSemiBold, fontSize: 16 },
});
