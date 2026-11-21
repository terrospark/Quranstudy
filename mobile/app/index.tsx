import { Redirect } from 'expo-router';
import { flags } from '../src/config/flags';
import { useOnboardingStore } from '../src/features/onboarding/onboardingStore';

export default function Index() {
  const completed = useOnboardingStore((s) => s.completed);
  if (flags.onboarding && !completed) {
    return <Redirect href="/onboarding" />;
  }
  return <Redirect href="/today" />;
}

