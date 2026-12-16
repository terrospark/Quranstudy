import { supabase } from '../api/supabase';
import { alertOnce } from './alertOnce';

/** Asks, then signs out. Phones keep bookmarks and unsynced writes for the account (state/reset.ts). Browser: confirmSignOut.web.ts. */
export function confirmSignOut(): void {
  alertOnce('Sign out?', 'You’ll need to sign in again to see your progress.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Sign out', style: 'destructive', onPress: () => void supabase.auth.signOut() },
  ]);
}
