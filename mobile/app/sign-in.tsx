import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AccessibleText as Text } from '../src/ui/AccessibleText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { OFFLINE_MESSAGE } from '../src/api/errors';
import { supabase } from '../src/api/supabase';
import { useJariya } from '../src/theme/theme';
import { MAX_FONT_SCALE } from '../src/theme/type';

/** If Supabase has not answered by then, let the user try again. */
const SIGN_IN_TIMEOUT_MS = 15_000;
const TIMED_OUT = Symbol('timed out');

type AuthMode = 'signIn' | 'signUp' | 'verify';

function withTimeout<T>(promise: Promise<T>): Promise<T | typeof TIMED_OUT> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise,
    new Promise<typeof TIMED_OUT>((resolve) => {
      timer = setTimeout(() => resolve(TIMED_OUT), SIGN_IN_TIMEOUT_MS);
    }),
  ]).finally(() => clearTimeout(timer));
}

export default function SignIn() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<AuthMode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setNotice(null);
  };

  const submit = async () => {
    const trimmedEmail = email.trim();
    if (mode === 'verify') {
      const token = otpCode.replace(/\s+/g, '');
      if (token.length !== 6) {
        setError('Enter the 6-digit verification code from your email.');
        return;
      }
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        const result = await withTimeout(
          supabase.auth.verifyOtp({ email: trimmedEmail, token, type: 'signup' }),
        );
        if (result === TIMED_OUT) setError(OFFLINE_MESSAGE);
        else if (result.error) setError(result.error.message);
        // On success, Supabase returns a session and the auth listener opens Today.
      } catch {
        setError(OFFLINE_MESSAGE);
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!trimmedEmail || !password) {
      setError('Please enter your email and password.');
      return;
    }
    if (mode === 'signUp') {
      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const authCall =
        mode === 'signUp'
          ? supabase.auth.signUp({ email: trimmedEmail, password })
          : supabase.auth.signInWithPassword({ email: trimmedEmail, password });

      const result = await withTimeout(authCall);

      if (result === TIMED_OUT) {
        setError(OFFLINE_MESSAGE);
      } else if (result.error) {
        setError(result.error.message);
      } else if (mode === 'signUp' && !result.data.session) {
        setOtpCode('');
        setConfirmPassword('');
        setNotice(`We sent a 6-digit verification code to ${trimmedEmail}.`);
        setMode('verify');
      }
    } catch {
      setError(OFFLINE_MESSAGE);
    } finally {
      setBusy(false);
    }
  };

  const resendCode = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await withTimeout(supabase.auth.resend({ type: 'signup', email: trimmedEmail }));
      if (result === TIMED_OUT) setError(OFFLINE_MESSAGE);
      else if (result.error) setError(result.error.message);
      else setNotice(`A new 6-digit code was sent to ${trimmedEmail}.`);
    } catch {
      setError(OFFLINE_MESSAGE);
    } finally {
      setBusy(false);
    }
  };

  const isSignUp = mode === 'signUp';
  const isVerify = mode === 'verify';
  const field = [styles.input, { color: j.ink, borderColor: j.outline, backgroundColor: j.surface }];
  return (
    <View style={[styles.root, { backgroundColor: j.bg, paddingTop: insets.top + 48 }]}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
        Jariya
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.subtitle, { color: j.soft }]}>
        {isVerify
          ? 'Enter the 6-digit code sent to your email to verify your account.'
          : isSignUp
            ? 'Create an account to sync your reading and memorization.'
            : 'Sign in to continue your Qur’an journey.'}
      </Text>

      {isVerify ? (
        <TextInput
          placeholder="6-digit code"
          placeholderTextColor={j.muted}
          keyboardType="number-pad"
          maxLength={6}
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          value={otpCode}
          onChangeText={setOtpCode}
          style={[...field, styles.otpInput]}
        />
      ) : (
        <>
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
            autoComplete={isSignUp ? 'new-password' : 'password'}
            value={password}
            onChangeText={setPassword}
            style={field}
          />
          {isSignUp && (
            <TextInput
              placeholder="Confirm password"
              placeholderTextColor={j.muted}
              secureTextEntry
              autoComplete="new-password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              style={field}
            />
          )}
        </>
      )}

      {notice && (
        <Text accessibilityRole="text" style={[styles.notice, { color: j.accent }]}>
          {notice}
        </Text>
      )}
      {error && (
        <Text accessibilityRole="alert" style={[styles.error, { color: j.error }]}>
          {error}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isVerify ? 'Verify code' : isSignUp ? 'Create account' : 'Sign in'}
        disabled={busy}
        onPress={submit}
        style={[styles.button, { backgroundColor: j.buttonFill, opacity: busy ? 0.6 : 1 }]}
      >
        <Text style={[styles.buttonText, { color: j.buttonInk }]}>
          {busy
            ? isVerify
              ? 'Verifying…'
              : isSignUp
                ? 'Creating account…'
                : 'Signing in…'
            : isVerify
              ? 'Verify & Sign in'
              : isSignUp
                ? 'Create account'
                : 'Sign in'}
        </Text>
      </Pressable>

      {isVerify ? (
        <View style={styles.verifyLinks}>
          <Pressable accessibilityRole="button" disabled={busy} onPress={resendCode} style={styles.link}>
            <Text style={[styles.linkText, { color: j.accent, fontFamily: 'Inter-SemiBold' }]}>
              Resend 6-digit code
            </Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => switchMode('signIn')} style={styles.link}>
            <Text style={[styles.linkText, { color: j.soft }]}>Back to Sign in</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={() => switchMode(isSignUp ? 'signIn' : 'signUp')}
          style={styles.link}
        >
          <Text style={[styles.linkText, { color: j.soft }]}>
            {isSignUp ? 'Already have an account? ' : 'New to Jariya? '}
            <Text style={{ color: j.accent, fontFamily: 'Inter-SemiBold' }}>
              {isSignUp ? 'Sign in' : 'Create account'}
            </Text>
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 24, gap: 14 },
  title: { fontFamily: 'Sora-SemiBold', fontSize: 34 },
  subtitle: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20, marginBottom: 8 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 16, fontFamily: 'Inter-Regular', fontSize: 16 },
  otpInput: { letterSpacing: 6, fontSize: 22, fontFamily: 'Inter-SemiBold', textAlign: 'center' },
  notice: { fontFamily: 'Inter-Medium', fontSize: 14, lineHeight: 20 },
  error: { fontFamily: 'Inter-Regular', fontSize: 14 },
  button: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  verifyLinks: { gap: 2, alignItems: 'center' },
  link: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  linkText: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
});
