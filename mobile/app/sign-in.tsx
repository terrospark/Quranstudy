import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleTextInput as TextInput } from '../src/ui/AccessibleTextInput';
import { AccessibleText as Text } from '../src/ui/AccessibleText';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../src/api/supabase';
import { copy } from '../src/copy';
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

/**
 * `authErrorMessage` answers in English. The messages it writes itself are shown in the app
 * language; anything else is Supabase's own wording and is passed through unchanged.
 */
function localAuthError(error: Parameters<typeof authErrorMessage>[0]): string {
  const english = authErrorMessage(error);
  const known: Record<string, string> = {
    'That code is wrong or has expired. Tap “Resend” to get a new code.': copy.signInErrCodeExpired,
    'Too many emails were requested. Please wait a minute and try again.': copy.signInErrRateLimit,
    'Choose a stronger password (at least 6 characters).': copy.signInErrWeakPassword,
    'An account with this email already exists. Sign in instead.': copy.signInErrExists,
    'That email address was not accepted. Check it and try again.': copy.signInErrEmailRejected,
    'Something went wrong. Please try again.': copy.quranLockGeneric,
  };
  return known[english] ?? english;
}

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
    if (result === TIMED_OUT) setError(copy.offlineMessage);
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
        setError(copy.signInErrCodeNeeded);
        return;
      }
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        const result = await withTimeout(
          supabase.auth.verifyOtp({ email: trimmedEmail, token, type: 'signup' }),
        );
        if (result === TIMED_OUT) setError(copy.offlineMessage);
        else if (result.error) setError(localAuthError(result.error));
        // On success, Supabase returns a session and the auth listener opens Today.
      } catch {
        setError(copy.offlineMessage);
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!trimmedEmail || !password) {
      setError(copy.signInErrMissing);
      return;
    }
    if (!isValidEmail(trimmedEmail)) {
      setError(copy.signInErrEmail);
      return;
    }
    if (mode === 'signUp') {
      if (password.length < 6) {
        setError(copy.signInErrPasswordShort);
        return;
      }
      if (password !== confirmPassword) {
        setError(copy.signInErrPasswordMismatch);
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
        setError(copy.offlineMessage);
      } else if (result.error) {
        if (mode === 'signIn' && isEmailNotConfirmed(result.error)) {
          await sendCodeForUnverifiedAccount(trimmedEmail);
        } else {
          setError(localAuthError(result.error));
        }
      } else if (mode === 'signUp' && result.data.user && result.data.user.identities?.length === 0) {
        // Supabase hides whether an address is registered: it answers success with no identities and
        // sends no code. Without this the user would wait on an email that never arrives.
        setError(copy.signInErrExists);
      } else if (mode === 'signUp' && !result.data.session) {
        showCodeScreen(copy.signInCodeSent(trimmedEmail));
      }
    } catch {
      setError(copy.offlineMessage);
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
    if (result === TIMED_OUT) setError(copy.offlineMessage);
    else if (result.error) setError(localAuthError(result.error));
    else showCodeScreen(copy.signInCodeResentUnverified(address));
  };

  const resendCode = async () => {
    const trimmedEmail = normaliseEmail(email);
    if (!trimmedEmail || cooldown > 0) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await withTimeout(supabase.auth.resend({ type: 'signup', email: trimmedEmail }));
      if (result === TIMED_OUT) setError(copy.offlineMessage);
      else if (result.error) setError(localAuthError(result.error));
      else {
        setNotice(copy.signInCodeResent(trimmedEmail));
        setCooldown(RESEND_COOLDOWN_SECONDS);
      }
    } catch {
      setError(copy.offlineMessage);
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
          ? copy.signInSubtitleVerify
          : isSignUp
            ? copy.signInSubtitleSignUp
            : copy.signInSubtitle}
      </Text>

      {isVerify ? (
        <TextInput
          placeholder={copy.signInCodePlaceholder}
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
            placeholder={copy.signInEmail}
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
            placeholder={copy.signInPassword}
            placeholderTextColor={j.muted}
            secureTextEntry
            autoComplete={isSignUp ? 'new-password' : 'password'}
            value={password}
            onChangeText={setPassword}
            style={field}
          />
          {isSignUp && (
            <TextInput
              placeholder={copy.signInConfirmPassword}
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
        accessibilityLabel={isVerify ? copy.signInVerifyLabel : isSignUp ? copy.signInCreateAccount : copy.signIn}
        disabled={busy}
        onPress={submit}
        style={[styles.button, { backgroundColor: j.buttonFill, opacity: busy ? 0.6 : 1 }]}
      >
        <Text style={[styles.buttonText, { color: j.buttonInk }]}>
          {busy
            ? isVerify
              ? copy.signInVerifying
              : isSignUp
                ? copy.signInCreating
                : copy.signInSigningIn
            : isVerify
              ? copy.signInVerifySubmit
              : isSignUp
                ? copy.signInCreateAccount
                : copy.signIn}
        </Text>
      </Pressable>

      {isVerify ? (
        <View style={styles.verifyLinks}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={cooldown > 0 ? copy.signInResendIn(cooldown) : copy.signInResend}
            accessibilityState={{ disabled: busy || cooldown > 0 }}
            disabled={busy || cooldown > 0}
            onPress={resendCode}
            style={styles.link}
          >
            <Text style={[styles.linkText, { color: cooldown > 0 ? j.muted : j.accent, fontFamily: 'Inter-SemiBold' }]}>
              {cooldown > 0 ? copy.signInResendIn(cooldown) : copy.signInResend}
            </Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => switchMode('signUp')} style={styles.link}>
            <Text style={[styles.linkText, { color: j.soft }]}>{copy.signInDifferentEmail}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => switchMode('signIn')} style={styles.link}>
            <Text style={[styles.linkText, { color: j.soft }]}>{copy.signInBackToSignIn}</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={() => switchMode(isSignUp ? 'signIn' : 'signUp')}
          style={styles.link}
        >
          <Text style={[styles.linkText, { color: j.soft }]}>
            {isSignUp ? copy.signInHaveAccount : copy.signInNewHere}
            <Text style={{ color: j.accent, fontFamily: 'Inter-SemiBold' }}>
              {isSignUp ? copy.signIn : copy.signInCreateAccount}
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
          accessibilityLabel={copy.welcomeChildJoin}
          onPress={() => router.push('/child-join')}
          style={styles.link}
        >
          <Text style={[styles.linkText, { color: j.accent }]}>{copy.welcomeChildJoin}</Text>
        </Pressable>
      )}
      <Pressable accessibilityRole="button" accessibilityLabel={copy.firstRunNotNow} onPress={leave} style={styles.link}>
        <Text style={[styles.linkText, { color: j.muted }]}>{copy.signInNotNowGuest}</Text>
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
