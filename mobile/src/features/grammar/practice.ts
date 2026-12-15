import { GROUND_PRACTICE } from './content/groundPractice';
import { LEVEL1_PRACTICE } from './content/level1Practice';
import { LEVEL2_PRACTICE } from './content/level2';
import { LEVEL3_PRACTICE } from './content/level3';
import type { Drill, Raw } from './content/make';
import { levelRungs, waypointById } from './route';

export type { Drill } from './content/make';


const RAW: Record<string, readonly Raw[]> = { ...GROUND_PRACTICE, ...LEVEL1_PRACTICE, ...LEVEL2_PRACTICE, ...LEVEL3_PRACTICE };

/** Shuffle options deterministically per drill, so the right answer is not always first. */
function placed(raw: Raw, id: string): Drill {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const n = raw.options.length;
  const shift = h % n;
  const options = raw.options.map((_, i) => raw.options[(i + shift) % n]);
  const answer = (raw.answer - shift + n) % n;
  return { ...raw, id, options, answer };
}

export const PRACTICE: Record<string, readonly Drill[]> = Object.fromEntries(
  Object.entries(RAW).map(([wpId, drills]) => [wpId, drills.map((d, i) => placed(d, `${wpId}.${i + 1}`))]),
);

/** How many chapters back the two look-back questions at the end of a chapter reach. */
const LOOK_BACK = [1, 4] as const;

/**
 * A chapter's questions: its own, then one from the chapter before and one from four chapters
 * back on the same level, so an older point is met again after a short gap and a longer one. A
 * look-back chapter asks the first question of each chapter since the last look-back instead.
 */
export const practiceFor = (waypointId: string): readonly Drill[] => {
  const w = waypointById(waypointId);
  if (!w) return PRACTICE[waypointId] ?? [];
  const level = levelRungs(w.level);
  const at = level.indexOf(w);
  const before = level.slice(0, at);
  if (w.review) {
    const last = before.map((r) => !!r.review).lastIndexOf(true);
    return before
      .slice(last + 1)
      .map((earlier) => PRACTICE[earlier.id]?.[0])
      .filter((d): d is Drill => d !== undefined);
  }
  const own = PRACTICE[waypointId] ?? [];
  const taught = before.filter((earlier) => (PRACTICE[earlier.id]?.length ?? 0) > 0);
  const older = LOOK_BACK.flatMap((back) => {
    const from = taught[taught.length - back];
    const theirs = from ? PRACTICE[from.id] : undefined;
    // Not the first question: the look-back chapter asks that one.
    return theirs ? [theirs[1 + ((at + back) % (theirs.length - 1))]] : [];
  });
  return [...own, ...older];
};
