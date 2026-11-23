import { LargeTitle } from '../../ui/LargeTitle';
import { useTabContentInset } from '../../ui/NowPlaying';
import { ProfileButton } from '../../ui/ProfileButton';
import { LockedPreview } from './GuestCards';

/** Practice for guests: the shape of the real tab, blurred, with one way to create an account. */
export function GuestPractice() {
  const inset = useTabContentInset();
  return (
    <LargeTitle title="Practice" right={<ProfileButton />} bottomInset={inset}>
      <LockedPreview rows={['Word practice', 'Listening', 'Review', 'Memorisation']} />
    </LargeTitle>
  );
}

/** Progress for guests. */
export function GuestProgress() {
  const inset = useTabContentInset();
  return (
    <LargeTitle title="Progress" right={<ProfileButton />} bottomInset={inset}>
      <LockedPreview rows={['Reading streak', 'Ayat read', 'This week', 'Memorisation']} />
    </LargeTitle>
  );
}
