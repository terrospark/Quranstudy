import type { DailyPortionState, DailyPortionUnit } from "../../api/types";

export interface StreamFill {
  fraction: number;
  done: number;
  goal: number;
  unit: DailyPortionUnit;
}

export function streamFill(w: DailyPortionState | undefined): StreamFill | null {
  if (!w || !w.settings) return null;
  const { unit, amount } = w.settings;
  const usePortion =
    unit === "ayahs" && w.portion != null && w.portion.total > 0;
  const done = usePortion ? w.portion!.done.length : w.today.amountDone;
  const goal = usePortion ? w.portion!.total : amount;
  const fraction = w.today.completed
    ? 1
    : goal > 0
      ? Math.min(done / goal, 1)
      : 0;
  return { fraction, done, goal, unit };
}
