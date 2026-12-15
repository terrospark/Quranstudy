import { copy } from '../../src/copy';
import { FatihahGuest } from '../../src/features/fatihah/FatihahLearn';
import { LearnNative } from '../../src/screens/learn/LearnNative';
import { useIsGuest } from '../../src/state/auth';
import { LargeTitle } from '../../src/ui/LargeTitle';
import { useTabContentInset } from '../../src/ui/NowPlaying';

/**
 * The Learn tab: Al-Fātiḥah, taught ayah by ayah (ADR 0010). The same React Native screen on every
 * platform, since the dyed Mushaf page is drawn with Reanimated. A guest sees the page undyed.
 */
export default function Learn() {
  const guest = useIsGuest();
  return guest ? <GuestLearn /> : <LearnNative />;
}

function GuestLearn() {
  const contentInset = useTabContentInset();
  return (
    <LargeTitle title={copy.tabLearn} bottomInset={contentInset}>
      <FatihahGuest />
    </LargeTitle>
  );
}
