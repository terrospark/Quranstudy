import type { Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { supabase } from '../api/supabase';
import { resetSignedOutState } from './reset';

const LOAD_TIMEOUT_MS = 4000;

export function useSession(): { session: Session | null; loading: boolean } {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!alive) return;
        setSession(data.session);
        setLoading(false);
      })
      .catch(() => alive && setLoading(false));
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'SIGNED_OUT') resetSignedOutState();
      if (!alive) return;
      setSession(next);
      setLoading(false);
    });
    // Safety net: never leave the app on a blank screen if neither source answers.
    const timer = setTimeout(() => alive && setLoading(false), LOAD_TIMEOUT_MS);
    return () => {
      clearTimeout(timer);
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return { session, loading };
}
