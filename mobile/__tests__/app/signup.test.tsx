import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import * as AppleAuthentication from 'expo-apple-authentication';
import { supabase } from '../../src/api/supabase';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import SignIn from '../../app/sign-in';

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const Screen = () => (
  <SafeAreaProvider initialMetrics={METRICS}>
    <SignIn />
  </SafeAreaProvider>
);

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => false) },
}));
jest.mock('expo-font', () => ({
  ...jest.requireActual('expo-font'),
  useFonts: () => [true, null],
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../src/api/supabase', () => ({
  supabase: {
    auth: {
      signUp: jest.fn(),
      signInWithPassword: jest.fn(),
      verifyOtp: jest.fn(),
      resend: jest.fn(),
      signInWithIdToken: jest.fn(),
      updateUser: jest.fn(),
    },
  },
}));
jest.mock('expo-apple-authentication', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pressable } = require('react-native');
  return {
    isAvailableAsync: jest.fn(),
    signInAsync: jest.fn(),
    AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
    AppleAuthenticationButtonType: { SIGN_IN: 0, CONTINUE: 1, SIGN_UP: 2 },
    AppleAuthenticationButtonStyle: { WHITE: 0, BLACK: 2 },
    AppleAuthenticationButton: ({ onPress }: { onPress: () => void }) => (
      <Pressable accessibilityRole="button" accessibilityLabel="Sign in with Apple" onPress={onPress} />
    ),
  };
});
jest.mock('expo-crypto', () => ({
  randomUUID: () => 'raw-nonce',
  digestStringAsync: jest.fn(async (_alg: string, value: string) => `sha256(${value})`),
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
}));

const auth = supabase.auth as unknown as Record<
  'signUp' | 'signInWithPassword' | 'verifyOtp' | 'resend' | 'signInWithIdToken' | 'updateUser',
  jest.Mock
>;
const apple = AppleAuthentication as unknown as Record<'isAvailableAsync' | 'signInAsync', jest.Mock>;
const flush = () => act(async () => { await Promise.resolve(); });

/** Fields carry a visible label and an example as placeholder; the code field keeps its placeholder. */
async function type(label: string, value: string) {
  await fireEvent.changeText(screen.getByLabelText(label), value);
}
/** The screen opens on the ways to sign in; the email form is behind "Continue with email". */
async function openEmail() {
  await render(<Screen />);
  await press('Continue with email');
}
async function press(name: string) {
  await fireEvent.press(screen.getByRole('button', { name }));
  await flush();
}
async function openSignUp() {
  await openEmail();
  await press('Create account');
}
async function submitSignUp(email = 'New.User@Example.com', password = 'secret1', confirm = 'secret1') {
  await type('Email', email);
  await type('Password', password);
  await type('Confirm password', confirm);
  await press('Create account');
}

beforeEach(() => {
  jest.clearAllMocks();
  auth.signUp.mockResolvedValue({ data: { user: { identities: [{ id: 'x' }] }, session: null }, error: null });
  auth.verifyOtp.mockResolvedValue({ data: {}, error: null });
  auth.resend.mockResolvedValue({ data: {}, error: null });
  auth.signInWithIdToken.mockResolvedValue({ data: {}, error: null });
  auth.updateUser.mockResolvedValue({ data: {}, error: null });
  apple.isAvailableAsync.mockResolvedValue(false);
});

describe('Sign in with Apple', () => {
  const open = async () => {
    apple.isAvailableAsync.mockResolvedValue(true);
    await render(<Screen />);
    await flush();
  };

  it('is not offered where the system does not have it', async () => {
    await render(<Screen />);
    await flush();
    expect(screen.queryByTestId('sign-in-apple')).toBeNull();
  });

  it('gives Apple the hashed one-time value and Supabase the token with the raw one, and keeps the name', async () => {
    apple.signInAsync.mockResolvedValue({ identityToken: 'apple-token', fullName: { givenName: 'Amina', familyName: 'Bello' } });
    await open();
    await press('Sign in with Apple');
    expect(apple.signInAsync).toHaveBeenCalledWith({ requestedScopes: [0, 1], nonce: 'sha256(raw-nonce)' });
    expect(auth.signInWithIdToken).toHaveBeenCalledWith({ provider: 'apple', token: 'apple-token', nonce: 'raw-nonce' });
    expect(auth.updateUser).toHaveBeenCalledWith({ data: { full_name: 'Amina Bello' } });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('does not touch the name on a later sign-in, when Apple no longer sends it', async () => {
    apple.signInAsync.mockResolvedValue({ identityToken: 'apple-token', fullName: null });
    await open();
    await press('Sign in with Apple');
    expect(auth.signInWithIdToken).toHaveBeenCalled();
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it('says nothing when the person closes Apple\u2019s sheet', async () => {
    apple.signInAsync.mockRejectedValue(Object.assign(new Error('cancelled'), { code: 'ERR_REQUEST_CANCELED' }));
    await open();
    await press('Sign in with Apple');
    expect(auth.signInWithIdToken).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows the reason when Supabase refuses the token', async () => {
    apple.signInAsync.mockResolvedValue({ identityToken: 'apple-token', fullName: null });
    auth.signInWithIdToken.mockResolvedValue({ data: {}, error: { message: 'Unacceptable audience in id_token' } });
    await open();
    await press('Sign in with Apple');
    expect(screen.getByRole('alert')).toHaveTextContent('Unacceptable audience in id_token');
  });

  it('is hidden while the 6-digit code is being entered', async () => {
    apple.isAvailableAsync.mockResolvedValue(true);
    await render(<Screen />);
    await flush();
    expect(screen.getByTestId('sign-in-apple')).toBeTruthy();
    await press('Continue with email');
    expect(screen.queryByTestId('sign-in-apple')).toBeNull();
    await press('Create account');
    await submitSignUp();
    expect(screen.queryByTestId('sign-in-apple')).toBeNull();
  });
});

it('offers no child-join link, since family setup is left out of the MVP', async () => {
  await render(<Screen />);
  expect(screen.getByRole('button', { name: 'Not now' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'My parent set this up for me' })).toBeNull();
});

describe('the first view, as on the design board', () => {
  it('shows the headline and the ways to sign in, with the email form out of sight', async () => {
    await render(<Screen />);
    expect(screen.getByRole('header')).toHaveTextContent(/Keep your reading\s+with you/);
    expect(screen.getByText('Sign in to save your place, notes and progress on every device.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continue with email' })).toBeTruthy();
    expect(screen.queryByLabelText('Email')).toBeNull();
    expect(screen.queryByLabelText('Password')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
  });

  it('offers no Google button while Google sign-in is not set up', async () => {
    await render(<Screen />);
    expect(screen.queryByText(/Google/)).toBeNull();
  });

  it('opens the email form from "Continue with email" and returns with "Other ways"', async () => {
    await openEmail();
    expect(screen.getByLabelText('Email')).toBeTruthy();
    expect(screen.getByLabelText('Password')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Continue with email' })).toBeNull();
    await press('Other ways');
    expect(screen.getByRole('button', { name: 'Continue with email' })).toBeTruthy();
    expect(screen.queryByLabelText('Email')).toBeNull();
  });

  it('clears an error left by the form when going back to the other ways', async () => {
    await openEmail();
    await press('Sign in');
    expect(screen.getByRole('alert')).toBeTruthy();
    await press('Other ways');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('links the terms line to the privacy page the app already has, and only on the first view', async () => {
    await render(<Screen />);
    const terms = screen.getByRole('link', { name: 'By continuing you agree to the Terms and Privacy Policy.' });
    await fireEvent.press(terms);
    expect(router.push).toHaveBeenCalledWith('/account/privacy');
    await press('Continue with email');
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('goes back when "Not now" is pressed', async () => {
    (router.canGoBack as jest.Mock).mockReturnValue(true);
    await render(<Screen />);
    await press('Not now');
    expect(router.back).toHaveBeenCalled();
  });

  it('switches between sign-in and account creation inside the email form', async () => {
    await openSignUp();
    expect(screen.getByLabelText('Confirm password')).toBeTruthy();
    await press('Back to Sign in');
    expect(screen.queryByLabelText('Confirm password')).toBeNull();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
  });
});

describe('creating an account with any email', () => {
  it('signs up with the trimmed, lower-cased address and asks for the 6-digit code', async () => {
    await openSignUp();
    await submitSignUp('  New.User@Example.com ');
    expect(auth.signUp).toHaveBeenCalledWith({ email: 'new.user@example.com', password: 'secret1' });
    expect(screen.getByPlaceholderText('6-digit code')).toBeTruthy();
    expect(screen.getByText(/6-digit verification code to new\.user@example\.com/)).toBeTruthy();
  });

  it('rejects a malformed address before calling the server', async () => {
    await openSignUp();
    await submitSignUp('not-an-email');
    expect(auth.signUp).not.toHaveBeenCalled();
    expect(screen.getByText(/valid email address/i)).toBeTruthy();
  });

  it('says so when the address already has an account instead of waiting for a code that never comes', async () => {
    auth.signUp.mockResolvedValue({ data: { user: { identities: [] }, session: null }, error: null });
    await openSignUp();
    await submitSignUp();
    expect(screen.queryByPlaceholderText('6-digit code')).toBeNull();
    expect(screen.getByText(/already exists. Sign in instead/i)).toBeTruthy();
  });

  it('shows the friendly message when too many emails were requested', async () => {
    auth.signUp.mockResolvedValue({ data: {}, error: { message: 'email rate limit exceeded', code: 'over_email_send_rate_limit', status: 429 } });
    await openSignUp();
    await submitSignUp();
    expect(screen.getByText(/Too many emails/)).toBeTruthy();
  });
});

describe('entering the 6-digit code', () => {
  async function reachVerify() {
    await openSignUp();
    await submitSignUp();
  }

  it('verifies the code as a signup token, ignoring spaces and non-digits', async () => {
    await reachVerify();
    await type('6-digit code', '123 456');
    await press('Verify code');
    expect(auth.verifyOtp).toHaveBeenCalledWith({ email: 'new.user@example.com', token: '123456', type: 'signup' });
  });

  it('asks for all six digits first', async () => {
    await reachVerify();
    await type('6-digit code', '12345');
    await press('Verify code');
    expect(auth.verifyOtp).not.toHaveBeenCalled();
    expect(screen.getByText(/Enter the 6-digit verification code/)).toBeTruthy();
  });

  it('explains a wrong or expired code and how to get a new one', async () => {
    auth.verifyOtp.mockResolvedValue({ data: {}, error: { message: 'Token has expired or is invalid', code: 'otp_expired' } });
    await reachVerify();
    await type('6-digit code', '000000');
    await press('Verify code');
    expect(screen.getByText(/wrong or has expired/i)).toBeTruthy();
  });

  it('locks Resend for 60s after a code was sent, then allows one and locks again', async () => {
    jest.useFakeTimers();
    await reachVerify();
    // The signup email only just went out, so Resend starts locked.
    expect(screen.getByText(/Resend code in 60s/)).toBeTruthy();
    await press('Resend code in 60s');
    expect(auth.resend).not.toHaveBeenCalled();
    // The countdown re-arms itself every second, so step it a second at a time.
    for (let i = 0; i < 60; i++) await act(async () => { jest.advanceTimersByTime(1000); });
    await press('Resend 6-digit code');
    expect(auth.resend).toHaveBeenCalledWith({ type: 'signup', email: 'new.user@example.com' });
    expect(screen.getByText(/new 6-digit code was sent/i)).toBeTruthy();
    expect(screen.getByText(/Resend code in 60s/)).toBeTruthy();
    jest.useRealTimers();
  });

  it('lets the user correct a mistyped email instead of being stuck', async () => {
    await reachVerify();
    await press('Use a different email');
    expect(screen.getByLabelText('Email')).toBeTruthy();
    expect(screen.queryByPlaceholderText('6-digit code')).toBeNull();
  });
});

describe('signing in to an account that never finished verification', () => {
  it('sends a fresh code and goes to the code screen', async () => {
    auth.signInWithPassword.mockResolvedValue({ data: {}, error: { message: 'Email not confirmed', code: 'email_not_confirmed' } });
    await openEmail();
    await type('Email', 'Late@Example.com');
    await type('Password', 'secret1');
    await press('Sign in');
    expect(auth.resend).toHaveBeenCalledWith({ type: 'signup', email: 'late@example.com' });
    expect(screen.getByPlaceholderText('6-digit code')).toBeTruthy();
    expect(screen.getByText(/email isn't verified yet/i)).toBeTruthy();
  });
});
