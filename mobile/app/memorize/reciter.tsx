import { copy } from '../../src/copy';
import { ReciterPicker } from '../../src/features/reader/ReciterSheet';
import { isPerfectlyTimed, useMemorizeReciter } from '../../src/features/memorize/memorizeReciter';

/** The voices Memorize can play in: only those Quran.com times to every word. */
export default function MemorizeReciterRoute() {
  const id = useMemorizeReciter((s) => s.id);
  const kind = useMemorizeReciter((s) => s.kind);
  const source = useMemorizeReciter((s) => s.source);
  const setReciter = useMemorizeReciter((s) => s.setReciter);
  return (
    <ReciterPicker
      pick={{ id, kind, source }}
      offer={isPerfectlyTimed}
      onPick={(r) => setReciter({ id: r.id, kind: r.kind, source: r.source })}
      subtitle={copy.memorizeReciterSubtitle}
    />
  );
}
