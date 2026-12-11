import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { supabase } from '../../api/supabase';

export type AppleSignInResult = { status: 'signedIn' } | { status: 'cancelled' } | { status: 'failed'; message: string };

const FAILED = 'Sign in with Apple did not finish. Please try again.';

/** True only where the system offers Sign in with Apple (iPhone and iPad, iOS 13 and later). */
export async function appleSignInAvailable(): Promise<boolean> {
  try {
    return await AppleAuthentication.isAvailableAsync();
  } catch {
    return false;
  }
}

function fullName(name: AppleAuthentication.AppleAuthenticationFullName | null): string {
  return [name?.givenName, name?.familyName].filter(Boolean).join(' ').trim();
}

/**
 * Shows Apple's own sheet and trades the identity token it returns for a Supabase session.
 * Apple is given only the hash of a one-time value and Supabase the value itself, so a token
 * captured elsewhere cannot be replayed here. The auth listener opens the app on success.
 */
export async function signInWithApple(): Promise<AppleSignInResult> {
  try {
    const nonce = Crypto.randomUUID();
    const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashed,
    });
    if (!credential.identityToken) return { status: 'failed', message: FAILED };
    const { error } = await supabase.auth.signInWithIdToken({
      provider: 'apple',
      token: credential.identityToken,
      nonce,
    });
    if (error) return { status: 'failed', message: error.message || FAILED };
    // Apple hands over the name on the very first sign-in only, so keep it now or never have it.
    const name = fullName(credential.fullName);
    if (name) await supabase.auth.updateUser({ data: { full_name: name } }).catch(() => undefined);
    return { status: 'signedIn' };
  } catch (e) {
    if ((e as { code?: string } | null)?.code === 'ERR_REQUEST_CANCELED') return { status: 'cancelled' };
    return { status: 'failed', message: FAILED };
  }
}

export type AppleDeletionCode = { status: 'code'; code: string } | { status: 'cancelled' } | { status: 'none' };

/**
 * Before deleting an account that signs in with Apple, Apple's sheet is shown once more for a
 * fresh one-time code, so the server can revoke Jariya's Apple access as Apple requires.
 * 'none' (not an Apple account, no Apple sheet here, or Apple failed) means delete without it;
 * 'cancelled' means the person closed the sheet, so nothing is deleted.
 */
export async function appleCodeForDeletion(): Promise<AppleDeletionCode> {
  try {
    const { data } = await supabase.auth.getSession();
    const providers = (data.session?.user.app_metadata?.providers as string[] | undefined) ?? [];
    const provider = data.session?.user.app_metadata?.provider as string | undefined;
    if (provider !== 'apple' && !providers.includes('apple')) return { status: 'none' };
    if (!(await appleSignInAvailable())) return { status: 'none' };
    const credential = await AppleAuthentication.signInAsync({ requestedScopes: [] });
    return credential.authorizationCode ? { status: 'code', code: credential.authorizationCode } : { status: 'none' };
  } catch (e) {
    if ((e as { code?: string } | null)?.code === 'ERR_REQUEST_CANCELED') return { status: 'cancelled' };
    return { status: 'none' };
  }
}
