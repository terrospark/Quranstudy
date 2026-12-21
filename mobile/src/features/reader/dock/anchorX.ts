/** The slots the bar can hold, left to right in a left-to-right layout. */
export type DockSlot = 'first' | 'meaning' | 'play' | 'panel' | 'listen';

const PADDING = 6;
const GAP = 2;
const PLAY_WIDTH = 60;

/**
 * Where the centre of a dock slot is, in points from the bar's physical left edge, so a hint's
 * arrow can point at it. The bar pads 6pt on each side and puts 2pt between slots; Play is 60
 * wide and the others share what is left equally. Null when the slot is not on the bar.
 * (Play's own 4pt side margin is left out: it moves the answer by about a point.)
 * In a right-to-left layout the slots run the other way: the caller mirrors the answer.
 */
export function dockSlotCenter(slot: DockSlot, slots: readonly DockSlot[], barWidth: number): number | null {
  const index = slots.indexOf(slot);
  if (index < 0) return null;
  const others = slots.filter((s) => s !== 'play').length;
  const hasPlay = slots.includes('play');
  const share = others > 0 ? (barWidth - PADDING * 2 - (hasPlay ? PLAY_WIDTH : 0) - (slots.length - 1) * GAP) / others : 0;
  let x = PADDING;
  for (let i = 0; i < index; i += 1) x += (slots[i] === 'play' ? PLAY_WIDTH : share) + GAP;
  return x + (slot === 'play' ? PLAY_WIDTH : share) / 2;
}
