import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from '../src/navigation/router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleTextInput as TextInput } from '../src/ui/AccessibleTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PIN_RE, USERNAME_RE, tokenFromPairingLink } from '../src/api/childLink';
import { joinWithPairing, joinWithPin } from '../src/api/childSession';
import { copy } from '../src/copy';
import { useJariya } from '../src/theme/theme';
import { pinFieldProps } from '../src/platform/pinField';
import { AccessibleText as Text } from '../src/ui/AccessibleText';
import { NativeOnly } from '../src/platform/NativeOnly';

type Mode = 'scan' | 'pin';

/** For a child's own phone: scan the code on the parent's phone, or type the username and PIN. */
function ChildJoin() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<Mode>('scan');
  const [permission, requestPermission] = useCameraPermissions();
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The camera reports the same code many times a second; only the first may start a sign-in. After a
  // refused or foreign code it stays shut until the child taps Scan again, so one bad code is not
  // sent to the server over and over.
  const handled = useRef(false);
  const [scanFailed, setScanFailed] = useState(false);

  const scanAgain = () => {
    handled.current = false;
    setScanFailed(false);
    setError(null);
  };
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/today'));

  const finish = () => {
    if (router.canDismiss()) router.dismissAll();
    router.replace('/today');
  };
  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await job();
      finish();
    } catch (e) {
      setScanFailed(true);
      setError(e instanceof Error ? e.message : 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const onScan = ({ data }: { data: string }) => {
    if (handled.current || busy) return;
    const token = tokenFromPairingLink(data);
    if (!token) {
      handled.current = true;
      setScanFailed(true);
      setError('That is not a Jariya code. Ask your parent to show the code from their app.');
      return;
    }
    handled.current = true;
    void run(() => joinWithPairing(token));
  };

  return (
    <View style={[styles.root, { backgroundColor: j.bg, paddingTop: 24, paddingBottom: insets.bottom + 16 }]}>
      <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
        {mode === 'scan' ? 'Scan your parent’s code' : 'Sign in with your PIN'}
      </Text>
      <Text style={[styles.note, { color: j.soft }]}>
        {mode === 'scan'
          ? 'Ask your parent to open your profile in Jariya on their phone and tap “Show code”.'
          : 'Type the username and PIN your parent chose for you.'}
      </Text>

      {mode === 'scan' ? (
        permission?.granted ? (
          <View style={styles.camera} accessibilityLabel="Camera for scanning the code">
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={onScan}
            />
          </View>
        ) : (
          <View style={[styles.camera, styles.center, { backgroundColor: j.surface }]}>
            <Text style={[styles.note, { color: j.soft, textAlign: 'center' }]}>
              {permission && !permission.canAskAgain
                ? 'The camera is turned off for Jariya. You can turn it on in Settings, or use your PIN instead.'
                : 'Jariya needs the camera to scan the code. It is not used for anything else.'}
            </Text>
            {(!permission || permission.canAskAgain) && (
              <Pressable accessibilityRole="button" accessibilityLabel="Allow camera" onPress={() => void requestPermission()} style={[styles.button, { backgroundColor: j.buttonFill }]}>
                <Text style={[styles.buttonText, { color: j.buttonInk }]}>Allow camera</Text>
              </Pressable>
            )}
          </View>
        )
      ) : (
        <View style={{ gap: 12 }}>
          <TextInput
            accessibilityLabel="Username"
            placeholder="Username"
            placeholderTextColor={j.muted}
            autoCapitalize="none"
            autoCorrect={false}
            value={username}
            onChangeText={(t) => setUsername(t.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20))}
            style={[styles.input, { color: j.ink, borderColor: j.outline, backgroundColor: j.surface }]}
          />
          <TextInput
            accessibilityLabel="PIN"
            placeholder="6-digit PIN"
            placeholderTextColor={j.muted}
            keyboardType="number-pad"
            secureTextEntry
            {...pinFieldProps}
            maxLength={6}
            value={pin}
            onChangeText={(t) => setPin(t.replace(/\D/g, '').slice(0, 6))}
            style={[styles.input, { color: j.ink, borderColor: j.outline, backgroundColor: j.surface }]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sign in"
            accessibilityState={{ disabled: busy || !USERNAME_RE.test(username) || !PIN_RE.test(pin) }}
            disabled={busy || !USERNAME_RE.test(username) || !PIN_RE.test(pin)}
            onPress={() => void run(() => joinWithPin(username, pin))}
            style={[styles.button, { backgroundColor: j.buttonFill, opacity: USERNAME_RE.test(username) && PIN_RE.test(pin) && !busy ? 1 : 0.5 }]}
          >
            <Text style={[styles.buttonText, { color: j.buttonInk }]}>Sign in</Text>
          </Pressable>
        </View>
      )}

      {error && (
        <Text accessibilityRole="alert" style={[styles.note, { color: j.error }]}>
          {error}
        </Text>
      )}
      {mode === 'scan' && scanFailed && (
        <Pressable accessibilityRole="button" accessibilityLabel={copy.quranChildScanAgain} onPress={scanAgain} style={[styles.button, { backgroundColor: j.buttonFill }]}>
          <Text style={[styles.buttonText, { color: j.buttonInk }]}>{copy.quranChildScanAgain}</Text>
        </Pressable>
      )}

      <Pressable
        accessibilityRole="button"
        onPress={() => {
          scanAgain();
          setMode(mode === 'scan' ? 'pin' : 'scan');
        }}
        style={styles.link}
      >
        <Text style={[styles.linkText, { color: j.accent }]}>{mode === 'scan' ? 'Use a username and PIN instead' : 'Scan a code instead'}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={leave} style={styles.link}>
        <Text style={[styles.linkText, { color: j.soft }]}>Back</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 24, gap: 14 },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 26 },
  note: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 21 },
  camera: { height: 320, borderRadius: 20, overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center', padding: 20, gap: 14 },
  input: { minHeight: 52, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, fontFamily: 'Inter-Regular', fontSize: 17 },
  button: { minHeight: 50, borderRadius: 25, paddingHorizontal: 22, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  linkText: { fontFamily: 'Inter-SemiBold', fontSize: 15 },
});

/** Browser build: the "this is in the Jariya app" card (src/platform/webPolicy). Phones: the screen. */
export default function ChildJoinRoute() {
  return (
    <NativeOnly feature="childSignIn">
      <ChildJoin />
    </NativeOnly>
  );
}
