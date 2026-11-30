import { router } from 'expo-router';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { supabase } from '../../src/api/supabase';
import { copy } from '../../src/copy';
import { AccountSection } from '../../src/features/account/AccountSection';
import { useJariya } from '../../src/theme/theme';
import { type as font } from '../../src/theme/type';
import { LargeTitle } from '../../src/ui/LargeTitle';

// A stack screen above the tabs, opened from Settings → Profile.
const leave = () => (router.canGoBack() ? router.back() : router.replace('/settings'));

function confirmSignOut() {
  Alert.alert('Sign out?', 'You’ll need your email and password to sign in again.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Sign out', style: 'destructive', onPress: () => void supabase.auth.signOut() },
  ]);
}

/** The account tools (download, consent, delete) and Sign out. */
export default function Profile() {
  const j = useJariya();
  return (
    <LargeTitle
      title={copy.settingsProfile}
      top={
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={leave} style={styles.back}>
          <Text style={[styles.backText, { color: j.accent }]}>‹ Back</Text>
        </Pressable>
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
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  backText: { fontFamily: font.uiSemiBold, fontSize: 16 },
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
