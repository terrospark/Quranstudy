import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { supabase } from '../api/supabase';
import { readStoredSession } from '../api/storedSession';
import { markStartup } from '../ui/startupTiming';
import { useAuth } from './auth';
import { rescheduleReminders } from '../features/reminders/notifications';
import { resetSignedOutState } from './reset';

const LOAD_TIMEOUT_MS = 4000;

export function useSession(): { session: Session | null; loading: boolean } {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    // getSession() below has answered: the saved session no longer decides anything.
    let answered = false;
    // Signed in on this phone: open the app now. getSession() refreshes an expired token behind it, and API
    // calls wait for that refresh. A refresh token the server rejects still signs out (SIGNED_OUT below).
    void readStoredSession().then((saved) => {
      if (!alive || answered || !saved) return;
      markStartup('signed in (saved session)');
      setSession(saved);
      useAuth.getState().set('in');
      setLoading(false);
    });
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        answered = true;
        markStartup('signed in (checked)');
        const offline = !!error && isAuthRetryableFetchError(error);
        // No session and not a network failure: nobody is signed in on this phone (a guest, or a sign-out
        // auth-js made at start-up before the listener below was attached). Reminders belong to a signed-in
        // Learner, so drop any left over. Offline with an expired token is a network failure: they stay.
        if (!data.session && !offline) {
          void rescheduleReminders(null).catch(() => {});
        }
        if (!alive) return;
        // Offline with an expired token: the account is still saved here, so stay on it rather than
        // dropping to sign-in. The next refresh that reaches the server settles it.
        if (!data.session && offline) {
          void readStoredSession().then((saved) => {
            if (!alive) return;
            setSession(saved);
            useAuth.getState().set(saved ? 'in' : 'out');
            setLoading(false);
          });
          return;
        }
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
      // The start-up state is getSession()'s answer above, which knows an offline refresh from a sign-out.
      if (event === 'INITIAL_SESSION') return;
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
