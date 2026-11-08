import { LargeTitle } from '../../src/ui/LargeTitle';
import { ProfileButton } from '../../src/ui/ProfileButton';

// Placeholder until the real screen lands.
export default function Today() {
  return <LargeTitle title="Today" right={<ProfileButton />} bottomInset={110} />;
}
