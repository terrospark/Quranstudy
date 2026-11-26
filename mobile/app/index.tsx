import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { useInterfaceLanguage } from '../src/i18n/store';
import { useSignedIn } from '../src/state/auth';
import { useWelcome } from '../src/state/welcome';

type Persisted = typeof useWelcome | typeof useInterfaceLanguage;

/** True once a persisted store has been read from storage. */
function useHydrated(store: Persisted) {
  const [ready, setReady] = useState(() => store.persist.hasHydrated());
  useEffect(() => {
    if (ready) return undefined;
    return store.persist.onFinishHydration(() => setReady(true));
  }, [ready, store]);
  return ready;
}

/**
 * A brand-new install picks its language, then answers who the app is for; everyone else goes
 * straight to Today.
 */
export default function Index() {
  const welcomeReady = useHydrated(useWelcome);
  const languageReady = useHydrated(useInterfaceLanguage);
  const ready = welcomeReady && languageReady;
  const done = useWelcome((s) => s.done);
  const chosen = useInterfaceLanguage((s) => s.account !== null);
  const signedIn = useSignedIn();
  if (!ready) return null;
  if (done || signedIn) return <Redirect href="/today" />;
  return <Redirect href={chosen ? '/welcome' : '/language'} />;
}
