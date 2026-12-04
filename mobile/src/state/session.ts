import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { supabase } from '../api/supabase';
import { useAuth } from './auth';
import { rescheduleReminders } from '../features/reminders/notifications';
import { resetSignedOutState } from './reset';

const LOAD_TIMEOUT_MS = 4000;

export function useSession(): { session: Session | null; loading: boolean } {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        // No session and not a network failure: nobody is signed in on this phone (a guest, or a sign-out
        // auth-js made at start-up before the listener below was attached). Reminders belong to a signed-in
        // Learner, so drop any left over. Offline with an expired token is a network failure: they stay.
        if (!data.session && !(error && isAuthRetryableFetchError(error))) {
          void rescheduleReminders(null).catch(() => {});
        }
        if (!alive) return;
        setSession(data.session);
        useAuth.getState().set(data.session ? 'in' : 'out');
        setLoading(false);
      })
      .catch(() => {
        if (!alive) return;
        if (useAuth.getState().state === 'unknown') useAuth.getState().set('out');
        setLoading(false);
      });
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'SIGNED_OUT') resetSignedOutState();
      if (!alive) return;
      setSession(next);
      useAuth.getState().set(next ? 'in' : 'out');
      setLoading(false);
    });
    // Safety net: never leave the app on a blank screen if neither source answers.
    const timer = setTimeout(() => {
      if (!alive) return;
      if (useAuth.getState().state === 'unknown') useAuth.getState().set('out');
      setLoading(false);
    }, LOAD_TIMEOUT_MS);
    return () => {
      clearTimeout(timer);
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return { session, loading };
}
