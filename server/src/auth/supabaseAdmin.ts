import { randomBytes, randomUUID } from 'node:crypto';
import type { AuthAdmin, DeviceSession } from '../account/routes.js';

/** Supabase Auth admin API (server-only; uses the service-role key). */
export class SupabaseAuthAdmin implements AuthAdmin {
  constructor(
    private readonly supabaseUrl: string,
    private readonly serviceRoleKey: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async deleteUser(userId: string): Promise<void> {
    const res = await this.fetchFn(
      `${this.supabaseUrl.replace(/\/$/, '')}/auth/v1/admin/users/${encodeURIComponent(userId)}`,
      {
        method: 'DELETE',
        // The credentials are in headers fetch would resend on a cross-site redirect: follow none.
        redirect: 'error',
        headers: {
          apikey: this.serviceRoleKey,
          Authorization: `Bearer ${this.serviceRoleKey}`,
        },
      },
    );
    if (!res.ok && res.status !== 404) {
      throw new Error(`Supabase admin deleteUser failed with HTTP ${res.status}`);
    }
  }

  async createDeviceSession(): Promise<DeviceSession> {
    const base = this.supabaseUrl.replace(/\/$/, '');
    const headers = {
      apikey: this.serviceRoleKey,
      Authorization: `Bearer ${this.serviceRoleKey}`,
      'Content-Type': 'application/json',
    };
    const email = `device-${randomUUID()}@devices.jariya.invalid`;
    const password = randomBytes(32).toString('base64url');
    const created = await this.fetchFn(`${base}/auth/v1/admin/users`, {
      method: 'POST',
      // The credentials are in headers fetch would resend on a cross-site redirect: follow none.
      redirect: 'error',
      headers,
      body: JSON.stringify({ email, password, email_confirm: true }),
    });
    if (!created.ok)
      throw new Error(`Supabase admin createUser failed with HTTP ${created.status}`);
    const user = (await created.json()) as { id: string };
    const signedIn = await this.fetchFn(`${base}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      // The credentials are in headers fetch would resend on a cross-site redirect: follow none.
      redirect: 'error',
      headers,
      body: JSON.stringify({ email, password }),
    });
    if (!signedIn.ok) {
      await this.deleteUser(user.id).catch(() => undefined);
      throw new Error(`Supabase device sign-in failed with HTTP ${signedIn.status}`);
    }
    const t = (await signedIn.json()) as {
      access_token: string;
      refresh_token: string;
      expires_in: number;
    };
    return {
      userId: user.id,
      accessToken: t.access_token,
      refreshToken: t.refresh_token,
      expiresIn: t.expires_in,
    };
  }
}
