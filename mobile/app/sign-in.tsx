import { useState } from 'react';
import { Linking, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AccessibleText as Text } from '../src/ui/AccessibleText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { OFFLINE_MESSAGE } from '../src/api/errors';
import { supabase } from '../src/api/supabase';
import { config } from '../src/config';
import { useJariya } from '../src/theme/theme';
import { MAX_FONT_SCALE } from '../src/theme/type';

/** If Supabase has not answered by then, let the user try again. */
const SIGN_IN_TIMEOUT_MS = 15_000;
const TIMED_OUT = Symbol('timed out');

export default function SignIn() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError(null);
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        supabase.auth.signInWithPassword({ email: email.trim(), password }),
        new Promise<typeof TIMED_OUT>((resolve) => {
          timer = setTimeout(() => resolve(TIMED_OUT), SIGN_IN_TIMEOUT_MS);
        }),
      ]);
      // On success the session listener swaps the protected route groups to Today.
      if (result === TIMED_OUT) setError(OFFLINE_MESSAGE);
      else if (result.error) setError(result.error.message);
    } catch {
      setError(OFFLINE_MESSAGE);
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  };

  const field = [styles.input, { color: j.ink, borderColor: j.outline, backgroundColor: j.surface }];
  return (
    <View style={[styles.root, { backgroundColor: j.bg, paddingTop: insets.top + 48 }]}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
        Jariya
      </Text>
      <TextInput
        placeholder="Email"
        placeholderTextColor={j.muted}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
        style={field}
      />
      <TextInput
        placeholder="Password"
        placeholderTextColor={j.muted}
        secureTextEntry
        autoComplete="password"
        value={password}
        onChangeText={setPassword}
        style={field}
      />
      {error && (
        <Text accessibilityRole="alert" style={[styles.error, { color: j.error }]}>
          {error}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Sign in"
        disabled={busy}
        onPress={submit}
        style={[styles.button, { backgroundColor: j.buttonFill, opacity: busy ? 0.6 : 1 }]}
      >
        <Text style={[styles.buttonText, { color: j.buttonInk }]}>Sign in</Text>
      </Pressable>
      <Pressable accessibilityRole="link" onPress={() => Linking.openURL(config.webUrl)} style={styles.link}>
        <Text style={[styles.linkText, { color: j.soft }]}>
          New to Jariya? <Text style={{ color: j.accent }}>Create your account on the web</Text> for now.
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 24, gap: 14 },
  title: { fontFamily: 'Sora-SemiBold', fontSize: 34, marginBottom: 16 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 16, fontFamily: 'Inter-Regular', fontSize: 16 },
  error: { fontFamily: 'Inter-Regular', fontSize: 14 },
  button: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
});
