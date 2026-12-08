/** What a spoken phrase asks the Listen screen to do. English only for now. */
export type ListenCommand =
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'next' }
  | { type: 'previous' }
  | { type: 'repeat'; times: number }
  | { type: 'slower' }
  | { type: 'normalSpeed' };

const COUNTS: Record<string, number> = { one: 1, once: 1, two: 2, twice: 2, three: 3, five: 5, '1': 1, '2': 2, '3': 3, '5': 5 };

export function parseListenCommand(transcript: string): ListenCommand | null {
  const text = transcript
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^please /, '');
  if (/^(?:play|resume|start playback)$/.test(text)) return { type: 'play' };
  if (/^(?:pause|stop|pause playback|stop playback)$/.test(text)) return { type: 'pause' };
  if (/^(?:next|go to next|go to the next) (?:ayah|verse)$/.test(text)) return { type: 'next' };
  if (/^(?:go back one|previous|prev|go to previous|go to the previous) (?:ayah|verse)$/.test(text)) return { type: 'previous' };
  const repeat = /^repeat each (?:ayah|verse) (\w+)(?: times?)?$/.exec(text);
  if (repeat) {
    const times = COUNTS[repeat[1]];
    return times ? { type: 'repeat', times } : null;
  }
  if (/^(?:slower|slow down)$/.test(text)) return { type: 'slower' };
  if (/^normal speed$/.test(text)) return { type: 'normalSpeed' };
  return null;
}
