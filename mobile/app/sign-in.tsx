import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleTextInput as TextInput } from '../src/ui/AccessibleTextInput';
import { AccessibleText as Text } from '../src/ui/AccessibleText';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { OFFLINE_MESSAGE } from '../src/api/errors';
import { supabase } from '../src/api/supabase';
import { appleSignInAvailable, signInWithApple } from '../src/features/auth/appleSignIn';
import {
  authErrorMessage,
  isEmailNotConfirmed,
  isValidEmail,
  normaliseEmail,
  OTP_LENGTH,
  RESEND_COOLDOWN_SECONDS,
} from '../src/features/auth/authErrors';
import { inMvp } from '../src/features/mvp';
import { useSignedIn } from '../src/state/auth';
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

/** Guests open this over the app, so leaving goes back; a cold start with no history lands on Today. */
const leave = () => (router.canGoBack() ? router.back() : router.replace('/today'));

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
  const [cooldown, setCooldown] = useState(0);
  const [appleOffered, setAppleOffered] = useState(false);
  const signedIn = useSignedIn();

  useEffect(() => {
    let live = true;
    void appleSignInAvailable().then((yes) => {
      if (live) setAppleOffered(yes);
    });
    return () => {
      live = false;
    };
  }, []);

  const withApple = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await withTimeout(signInWithApple());
    if (result === TIMED_OUT) setError(OFFLINE_MESSAGE);
    else if (result.status === 'failed') setError(result.message);
    // Signed in: the auth listener closes this screen. Cancelled: say nothing.
    setBusy(false);
  };

  // Signing in or finishing sign-up closes this screen and returns to wherever the person was.
  useEffect(() => {
    if (signedIn) leave();
  }, [signedIn]);

  // Counts the resend lock down one second at a time; Supabase rate-limits sends per address.
  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setNotice(null);
  };

  const submit = async () => {
    const trimmedEmail = normaliseEmail(email);
    if (mode === 'verify') {
      const token = otpCode.replace(/\D/g, '');
      if (token.length !== OTP_LENGTH) {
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
        else if (result.error) setError(authErrorMessage(result.error));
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
    if (!isValidEmail(trimmedEmail)) {
      setError('Enter a valid email address.');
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
        if (mode === 'signIn' && isEmailNotConfirmed(result.error)) {
          await sendCodeForUnverifiedAccount(trimmedEmail);
        } else {
          setError(authErrorMessage(result.error));
        }
      } else if (mode === 'signUp' && result.data.user && result.data.user.identities?.length === 0) {
        // Supabase hides whether an address is registered: it answers success with no identities and
        // sends no code. Without this the user would wait on an email that never arrives.
        setError('An account with this email already exists. Sign in instead.');
      } else if (mode === 'signUp' && !result.data.session) {
        showCodeScreen(`We sent a 6-digit verification code to ${trimmedEmail}.`);
      }
    } catch {
      setError(OFFLINE_MESSAGE);
    } finally {
      setBusy(false);
    }
  };

  const showCodeScreen = (message: string) => {
    setOtpCode('');
    setConfirmPassword('');
    setError(null);
    setNotice(message);
    setCooldown(RESEND_COOLDOWN_SECONDS);
    setMode('verify');
  };

  /** The account exists but never entered its code: send a new one and continue where they left off. */
  const sendCodeForUnverifiedAccount = async (address: string) => {
    const result = await withTimeout(supabase.auth.resend({ type: 'signup', email: address }));
    if (result === TIMED_OUT) setError(OFFLINE_MESSAGE);
    else if (result.error) setError(authErrorMessage(result.error));
    else showCodeScreen(`Let’s finish verifying your email. We sent a new 6-digit code to ${address}.`);
  };

  const resendCode = async () => {
    const trimmedEmail = normaliseEmail(email);
    if (!trimmedEmail || cooldown > 0) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await withTimeout(supabase.auth.resend({ type: 'signup', email: trimmedEmail }));
      if (result === TIMED_OUT) setError(OFFLINE_MESSAGE);
      else if (result.error) setError(authErrorMessage(result.error));
      else {
        setNotice(`A new 6-digit code was sent to ${trimmedEmail}.`);
        setCooldown(RESEND_COOLDOWN_SECONDS);
      }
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
            ? 'Create a free account to track your reading, streaks and memorisation. Everything you have saved so far comes with you.'
            : 'Sign in to continue your Qur’an journey.'}
      </Text>

      {isVerify ? (
        <TextInput
          placeholder="6-digit code"
          placeholderTextColor={j.muted}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          value={otpCode}
          onChangeText={(text) => setOtpCode(text.replace(/\D/g, '').slice(0, OTP_LENGTH))}
          style={[...field, styles.otpInput]}
        />
      ) : (
        <>
          <TextInput
            placeholder="Email"
            placeholderTextColor={j.muted}
            autoCapitalize="none"
            autoCorrect={false}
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend 6-digit code'}
            accessibilityState={{ disabled: busy || cooldown > 0 }}
            disabled={busy || cooldown > 0}
            onPress={resendCode}
            style={styles.link}
          >
            <Text style={[styles.linkText, { color: cooldown > 0 ? j.muted : j.accent, fontFamily: 'Inter-SemiBold' }]}>
              {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend 6-digit code'}
            </Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => switchMode('signUp')} style={styles.link}>
            <Text style={[styles.linkText, { color: j.soft }]}>Use a different email</Text>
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
      {appleOffered && !isVerify && (
        <View testID="sign-in-apple" pointerEvents={busy ? 'none' : 'auto'} style={{ opacity: busy ? 0.6 : 1 }}>
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={
              isSignUp
                ? AppleAuthentication.AppleAuthenticationButtonType.SIGN_UP
                : AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN
            }
            buttonStyle={
              j.dark
                ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
            }
            cornerRadius={24}
            onPress={withApple}
            style={styles.apple}
          />
        </View>
      )}
      {inMvp('family') && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="My parent set this up for me"
          onPress={() => router.push('/child-join')}
          style={styles.link}
        >
          <Text style={[styles.linkText, { color: j.accent }]}>My parent set this up for me</Text>
        </Pressable>
      )}
      <Pressable accessibilityRole="button" accessibilityLabel="Not now" onPress={leave} style={styles.link}>
        <Text style={[styles.linkText, { color: j.muted }]}>Not now, keep reading as a guest</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 24, gap: 14 },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 34 },
  subtitle: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20, marginBottom: 8 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 16, fontFamily: 'Inter-Regular', fontSize: 16 },
  otpInput: { letterSpacing: 6, fontSize: 22, fontFamily: 'Inter-SemiBold', textAlign: 'center' },
  notice: { fontFamily: 'Inter-Medium', fontSize: 14, lineHeight: 20 },
  error: { fontFamily: 'Inter-Regular', fontSize: 14 },
  button: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  apple: { height: 48, width: '100%' },
  verifyLinks: { gap: 2, alignItems: 'center' },
  link: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  linkText: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
});
