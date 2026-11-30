/** Pure helpers for the sign-in / sign-up / 6-digit-code flow, kept out of the screen so they test alone. */

export const OTP_LENGTH = 6;

/** Seconds a user must wait before asking for another code; Supabase also limits sends per address. */
export const RESEND_COOLDOWN_SECONDS = 60;

type AuthErrorLike = { message?: string; code?: string; status?: number };

export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[^\s@.]{2,}$/.test(email);
}

export function isEmailNotConfirmed(error: AuthErrorLike): boolean {
  return error.code === 'email_not_confirmed' || /email not confirmed/i.test(error.message ?? '');
}

export function authErrorMessage(error: AuthErrorLike): string {
  const message = error.message ?? '';
  if (error.code === 'otp_expired' || /token has expired or is invalid|otp.*expired/i.test(message)) {
    return 'That code is wrong or has expired. Tap “Resend” to get a new code.';
  }
  if (error.code === 'over_email_send_rate_limit' || error.status === 429 || /rate limit/i.test(message)) {
    return 'Too many emails were requested. Please wait a minute and try again.';
  }
  if (error.code === 'weak_password') return 'Choose a stronger password (at least 6 characters).';
  if (error.code === 'user_already_exists' || /already registered/i.test(message)) {
    return 'An account with this email already exists. Sign in instead.';
  }
  if (error.code === 'email_address_invalid') return 'That email address was not accepted. Check it and try again.';
  return message || 'Something went wrong. Please try again.';
}
