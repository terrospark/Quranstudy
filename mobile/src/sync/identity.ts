import { supabase } from '../api/supabase';

/** Current account id, used to scope the durable outbox. Null when signed out. */
export async function currentUserId(): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getSession();
    return data?.session?.user.id ?? null;
  } catch {
    return null;
  }
}
