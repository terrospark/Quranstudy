import { HINTS, hintText, useHint, type HintId } from '../features/hints';
import { HintBubble } from '../features/hints/HintBubble';

/** The two one-line tips that sit in the flow of a screen, not over the Reader. */
type TipHintId = Extract<HintId, 'tafsir.size' | 'practice.word'>;

const SCREEN = Object.fromEntries(HINTS.map((h) => [h.id, h.screen])) as Record<HintId, (typeof HINTS)[number]['screen']>;

/**
 * A one-line tip in the flow of its screen. It shows after a quiet moment, finishes when the
 * screen calls `hintDid(id)` for the thing it points at, and takes no space when there is
 * nothing to show. `hidden` is the screen saying this is not a quiet moment.
 */
export function Tip({ id, hidden = false }: { id: TipHintId; hidden?: boolean }) {
  const { hint, phase, notNow } = useHint(SCREEN[id], { eligible: [id], quiet: !hidden });
  if (!hint) return null;
  const text = hintText(hint);
  return <HintBubble key={hint} id={hint} body={text.body} phase={phase} onNotNow={notNow} />;
}
