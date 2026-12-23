import { childDeviceText, familyText } from '../src/features/family/familyText';
import { errorText } from '../src/api/errorText';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from '../src/navigation/router';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleTextInput as TextInput } from '../src/ui/AccessibleTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PIN_RE, SIGN_IN_NAME_MAX, isEmail, isSignInName, tokenFromPairingLink } from '../src/api/childLink';
import { ApiError } from '../src/api/errors';
import { joinWithPairing, joinWithPin } from '../src/api/childSession';
import { copy } from '../src/copy';
import { useJariya } from '../src/theme/theme';
import { pinFieldProps } from '../src/platform/pinField';
import { AccessibleText as Text } from '../src/ui/AccessibleText';
import { NativeOnly } from '../src/platform/NativeOnly';

type Mode = 'scan' | 'pin';

/** For a child's own phone: scan the code on the parent's phone, or type your parent's email, name and PIN. */
function ChildJoin() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  // Android draws this page behind the status bar and the keyboard; an iPhone's modal card does neither.
  const android = Platform.OS === 'android';
  const [mode, setMode] = useState<Mode>('scan');
  const [permission, requestPermission] = useCameraPermissions();
  const [email, setEmail] = useState('');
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
  const canSignIn = isEmail(email) && isSignInName(username) && PIN_RE.test(pin) && !busy;
  /** Typed sign-in: a wrong email, name or PIN and a lock-out have our own lines, never the server's. */
  const typedError = (e: unknown) => {
    if (e instanceof ApiError && (e.code === 'locked' || e.status === 429)) return copy.childJoinLocked;
    if (e instanceof ApiError && e.code === 'wrong_credentials') return copy.childJoinWrong;
    return null;
  };
  const run = async (job: () => Promise<void>, explain: (e: unknown) => string | null = () => null) => {
    setBusy(true);
    setError(null);
    try {
      await job();
      finish();
    } catch (e) {
      setScanFailed(true);
      setError(explain(e) ?? errorText(e, copy.quranLockGeneric));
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
      setError(childDeviceText('notJariyaCode'));
      return;
    }
    handled.current = true;
    void run(() => joinWithPairing(token));
  };

  return (
    <KeyboardAvoidingView testID="child-join" enabled={android} behavior="padding" style={[styles.root, { backgroundColor: j.bg }]}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.page, { paddingTop: 24 + (android ? insets.top : 0), paddingBottom: insets.bottom + 16 }]}
      >
        <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
          {childDeviceText(mode === 'scan' ? 'scanTitle' : 'pinTitle')}
        </Text>
        <Text style={[styles.note, { color: j.soft }]}>
          {mode === 'scan'
            ? childDeviceText('scanHow', { button: familyText('codeShow') })
            : copy.childJoinTypeHint}
        </Text>

        {mode === 'scan' ? (
          permission?.granted ? (
            <View style={styles.camera} accessibilityLabel={childDeviceText('camera')}>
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
                  ? childDeviceText('cameraOff')
                  : childDeviceText('cameraWhy')}
              </Text>
              {(!permission || permission.canAskAgain) && (
                <Pressable accessibilityRole="button" accessibilityLabel={childDeviceText('allowCamera')} onPress={() => void requestPermission()} style={[styles.button, { backgroundColor: j.buttonFill }]}>
                  <Text style={[styles.buttonText, { color: j.buttonInk }]}>{childDeviceText('allowCamera')}</Text>
                </Pressable>
              )}
            </View>
          )
        ) : (
          <View style={{ gap: 12 }}>
            <TextInput
              accessibilityLabel={copy.childJoinEmailLabel}
              placeholder={copy.childJoinEmailLabel}
              placeholderTextColor={j.muted}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="emailAddress"
              value={email}
              onChangeText={setEmail}
              style={[styles.input, { color: j.ink, borderColor: j.outline, backgroundColor: j.surface }]}
            />
            <TextInput
              accessibilityLabel={copy.childJoinNameLabel}
              placeholder={copy.childJoinNameLabel}
              placeholderTextColor={j.muted}
              autoCapitalize="words"
              autoCorrect={false}
              maxLength={SIGN_IN_NAME_MAX}
              value={username}
              onChangeText={setUsername}
              style={[styles.input, { color: j.ink, borderColor: j.outline, backgroundColor: j.surface }]}
            />
            <TextInput
              accessibilityLabel={childDeviceText('pin')}
              placeholder={childDeviceText('pinPlaceholder')}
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
              accessibilityLabel={copy.signIn}
              accessibilityState={{ disabled: !canSignIn }}
              disabled={!canSignIn}
              onPress={() => void run(() => joinWithPin(email, username, pin), typedError)}
              style={[styles.button, { backgroundColor: j.buttonFill, opacity: canSignIn ? 1 : 0.5 }]}
            >
              <Text style={[styles.buttonText, { color: j.buttonInk }]}>{copy.signIn}</Text>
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
          <Text style={[styles.linkText, { color: j.accent }]}>{mode === 'scan' ? copy.childJoinUseName : childDeviceText('scanInstead')}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={copy.readerBack} onPress={leave} style={styles.link}>
          <Text style={[styles.linkText, { color: j.soft }]}>{copy.readerBack}</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  page: { flexGrow: 1, paddingHorizontal: 24, gap: 14 },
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
