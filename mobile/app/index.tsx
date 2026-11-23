import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { useSignedIn } from '../src/state/auth';
import { useWelcome } from '../src/state/welcome';

/** True once the saved first-open answers have been read from storage. */
function useWelcomeReady() {
  const [ready, setReady] = useState(() => useWelcome.persist.hasHydrated());
  useEffect(() => {
    if (ready) return undefined;
    return useWelcome.persist.onFinishHydration(() => setReady(true));
  }, [ready]);
  return ready;
}

/** A brand-new install asks who the app is for; everyone else goes straight to Today. */
export default function Index() {
  const ready = useWelcomeReady();
  const done = useWelcome((s) => s.done);
  const signedIn = useSignedIn();
  if (!ready) return null;
  return <Redirect href={done || signedIn ? '/today' : '/welcome'} />;
}
