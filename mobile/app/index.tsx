import { Redirect } from 'expo-router';
import { useInterfaceLanguage } from '../src/i18n/store';
import { useSignedIn } from '../src/state/auth';
import { useWelcome } from '../src/state/welcome';

/**
 * A brand-new install picks its language, then answers who the app is for; everyone else goes
 * straight to Today. The root layout shows no screen until saved state has loaded.
 */
export default function Index() {
  const done = useWelcome((s) => s.done);
  const chosen = useInterfaceLanguage((s) => s.account !== null);
  const signedIn = useSignedIn();
  if (done || signedIn) return <Redirect href="/today" />;
  return <Redirect href={chosen ? '/welcome' : '/language'} />;
}
