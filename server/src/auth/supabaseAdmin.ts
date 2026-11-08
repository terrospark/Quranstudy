import type { AuthAdmin } from '../account/routes.js';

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
}
