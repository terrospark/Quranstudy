import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';

export interface AuthUser {
  id: string;
  email: string | null;
}

export type TokenVerifier = (token: string) => Promise<AuthUser>;

export class AuthError extends Error {}

function toUser(payload: JWTPayload): AuthUser {
  if (typeof payload.sub !== 'string' || payload.sub.length === 0) {
    throw new AuthError('Token has no subject');
  }
  return { id: payload.sub, email: typeof payload.email === 'string' ? payload.email : null };
}

/**
 * Verifies Supabase Auth access tokens: against the project's JWKS (asymmetric keys), or
 * with the legacy HS256 secret when one is configured.
 */
export function createSupabaseVerifier(opts: {
  supabaseUrl?: string | undefined;
  jwtSecret?: string | undefined;
}): TokenVerifier | null {
  const verifyOpts = { audience: 'authenticated' };
  if (opts.jwtSecret) {
    const key = new TextEncoder().encode(opts.jwtSecret);
    return async (token) => {
      try {
        return toUser((await jwtVerify(token, key, verifyOpts)).payload);
      } catch (e) {
        throw e instanceof AuthError ? e : new AuthError('Invalid token');
      }
    };
  }
  if (opts.supabaseUrl) {
    const base = opts.supabaseUrl.replace(/\/$/, '');
    const jwks = createRemoteJWKSet(new URL(`${base}/auth/v1/.well-known/jwks.json`));
    return async (token) => {
      try {
        return toUser(
          (await jwtVerify(token, jwks, { ...verifyOpts, issuer: `${base}/auth/v1` })).payload,
        );
      } catch (e) {
        throw e instanceof AuthError ? e : new AuthError('Invalid token');
      }
    };
  }
  return null;
}
