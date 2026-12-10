import { supabase } from '../api/supabase';
import { copy } from '../copy';
import { drainOutbox } from '../sync/drain';
import { pendingCount } from '../sync/outbox';
import { currentUserId } from '../sync/identity';
import { sweepPersonalKeys } from './signOutSweep';

const FLUSH_TIMEOUT_MS = 8_000;

const ask = (text: string): boolean => (typeof window === 'undefined' ? false : window.confirm(text));

/**
 * Browser Sign out (react-native-web's Alert shows nothing, so this uses the browser's own dialog).
 * 1. Try to send unsynced progress; if some is still waiting, say it will be lost and ask again.
 * 2. End the session on this browser only (`scope: 'local'`), so the person's phone stays signed in.
 * 3. Remove everything personal from this browser (signOutSweep.ts) and reload, so no copy held in
 *    memory is written back.
 * Only this explicit Sign out wipes. A session the server rejects (state/session.ts) does not.
 */
export async function signOutOnWeb(confirmFn: (text: string) => boolean = ask): Promise<boolean> {
  if (!confirmFn(`${copy.webSignOutTitle}\n\n${copy.webSignOutBody}`)) return false;
  const userId = await currentUserId();
  if (userId) {
    try {
      await Promise.race([drainOutbox(userId), new Promise((r) => setTimeout(r, FLUSH_TIMEOUT_MS))]);
    } catch {
      // offline: counted below
    }
    const left = await pendingCount(userId).catch(() => 0);
    if (left > 0 && !confirmFn(`${copy.webSignOutPendingTitle}\n\n${copy.webSignOutPendingBody}`)) return false;
  }
  await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
  // Let the SIGNED_OUT reset (state/reset.ts) finish its own writes, then sweep over them.
  await new Promise((r) => setTimeout(r, 50));
  try {
    sweepPersonalKeys(localStorage);
    sweepPersonalKeys(sessionStorage);
  } catch {
    // storage blocked: nothing was saved there
  }
  window.location.replace('/');
  return true;
}

export function confirmSignOut(): void {
  void signOutOnWeb();
}
