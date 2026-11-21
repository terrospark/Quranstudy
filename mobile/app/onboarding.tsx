import { swiftUIScreens } from '../src/ui/swift/available';
import { OnboardingSwift } from '../src/screens/onboarding/OnboardingSwift';
import { OnboardingNative } from '../src/features/onboarding/OnboardingNative';

export default function OnboardingRoute() {
  return swiftUIScreens() ? <OnboardingSwift /> : <OnboardingNative />;
}
