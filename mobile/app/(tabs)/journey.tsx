import { Redirect } from 'expo-router';

/** Journey tab is merged into Today (streak/portions) and Hifz (memorisation map); redirects for deep link compatibility. */
export default function JourneyTabRedirect() {
  return <Redirect href="/(tabs)/today" />;
}
