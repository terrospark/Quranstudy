import { addDays } from './dates.js';

/**
 * QHVLE Phase 1 — pure reading-habit rules (spec §4.3, §4.4, §10).
 *
 * No database, no clock, no side effects: everything is derived from one day-per-row
 * slice of the learner's local calendar. Keeping the rules here makes them unit-testable
 * and satisfies the spec's "keep algorithm logic separate from UI / transport".
 *
 * Decisions (documented, since the spec leaves them open):
 *  - A day qualifies only when ayah progress exists (`ayahsRead > 0`). Foreground time
 *    alone is supporting data, never proof of reading (spec :130, :1061 — "meaningful
 *    reading activity rather than merely opening the Mushaf").
 *  - Multiple sessions in one day are aggregated into a single HabitDay (`sessions`).
 *  - Goal adjustments are recommendations only; the learner accepts or rejects them.
 *  - A deliberately chosen rest day is never, by itself, a reason to reduce a goal.
 */

/** One local calendar day of aggregated reading activity. */
export interface HabitDay {
  /** Local 'YYYY-MM-DD'. */
  date: string;
  /** Distinct ayat with recorded progress that day. */
  ayahsRead: number;
  /** Active foreground seconds in the reader that day. */
  seconds: number;
  /** Number of qualifying sessions aggregated into this day (0 when none). */
  sessions: number;
  /** Whether the day's reading target was met (daily_portion_days.completed). */
  targetMet: boolean;
  /** Learner explicitly marked a rest day; excluded from "struggling" decisions. */
  restDay?: boolean;
}

export interface HabitMetrics {
  /** C = D/28*100 — % of the window with a qualifying session. */
  consistency_pct: number;
  /** G = T/28*100 — % of the window that met the target. */
  goal_completion_pct: number;
  qualifying_days_7: number;
  qualifying_days_28: number;
  target_days_7: number;
  target_days_28: number;
  sessions_7: number;
  active_seconds_7: number;
  window_days: number;
  last_qualifying_date: string | null;
  /** Whole local days since meaningful activity; null when there has been none. */
  inactivity_days: number | null;
  /** The 3-of-7 North Star qualifier (spec :1059-1061). */
  weekly_consistent: boolean;
}

export const HABIT_WINDOW_DAYS = 28;
export const GOAL_EVALUATION_DAYS = 7;
/** Day bands for inactivity recovery (spec :476-483). */
export const INACTIVITY_BANDS = { smallerFrom: 2, restartFrom: 4, reassessFrom: 8 } as const;

/** Configurable rule subset (spec §22), with the shipped defaults. Pure data only. */
export interface HabitRules {
  evaluationWindowDays: number;
  goalAdjustmentDays: number;
  maximumIncreasePercent: number;
}
export const DEFAULT_HABIT_RULES: HabitRules = {
  evaluationWindowDays: HABIT_WINDOW_DAYS,
  goalAdjustmentDays: GOAL_EVALUATION_DAYS,
  maximumIncreasePercent: 10,
};

/** A day is qualifying when real ayah progress exists, not merely time spent. */
export function isQualifying(day: HabitDay): boolean {
  return day.ayahsRead > 0;
}

export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number) as [number, number, number];
  const [ty, tm, td] = to.split('-').map(Number) as [number, number, number];
  const a = Date.UTC(fy, fm - 1, fd);
  const b = Date.UTC(ty, tm - 1, td);
  return Math.round((b - a) / 86_400_000);
}

const pct = (n: number, total: number): number => (total <= 0 ? 0 : Math.round((n / total) * 100));

/**
 * Rolling-window consistency and target-completion metrics (spec §4.3 :131-142).
 * `today` is included as the final day of the window. Days after `today` are ignored.
 */
export function calculateHabitMetrics(
  days: readonly HabitDay[],
  today: string,
  windowDays: number = HABIT_WINDOW_DAYS,
  rules: HabitRules = DEFAULT_HABIT_RULES,
): HabitMetrics {
  const start = addDays(today, -(windowDays - 1));
  const inWindow = days.filter((d) => d.date >= start && d.date <= today);
  const qualifying = inWindow.filter(isQualifying);
  const onTarget = qualifying.filter((d) => d.targetMet);

  const last7Start = addDays(today, -(rules.goalAdjustmentDays - 1));
  const last7 = inWindow.filter((d) => d.date >= last7Start);
  const q7 = last7.filter(isQualifying);

  const qualifyingDates = qualifying.map((d) => d.date).sort();
  const lastQualifying = qualifyingDates.at(-1) ?? null;

  return {
    consistency_pct: pct(qualifying.length, windowDays),
    goal_completion_pct: pct(onTarget.length, windowDays),
    qualifying_days_7: q7.length,
    qualifying_days_28: qualifying.length,
    target_days_7: q7.filter((d) => d.targetMet).length,
    target_days_28: onTarget.length,
    sessions_7: q7.reduce((n, d) => n + (d.sessions || (isQualifying(d) ? 1 : 0)), 0),
    active_seconds_7: q7.reduce((n, d) => n + Math.max(0, d.seconds), 0),
    window_days: windowDays,
    last_qualifying_date: lastQualifying,
    inactivity_days: lastQualifying ? daysBetween(lastQualifying, today) : null,
    weekly_consistent: q7.filter((d) => d.targetMet).length >= 3,
  };
}

export type GoalAdjustment = 'increase_5' | 'maintain' | 'reduce_10' | 'restart' | 'none';

export interface GoalAdjustmentInput {
  /** Target met on how many of the last 7 days (rest days excluded by the caller). */
  achievementsLast7: number;
  currentAmount: number;
  /** Fixed goals are never increased or auto-changed. */
  fixedGoal: boolean;
  /** Learner's ceiling; null means the algorithm's own cap applies. */
  maxDailyTarget: number | null;
  unit: 'ayahs' | 'pages' | 'minutes' | 'juz';
  /** Whole days since meaningful activity. */
  inactivityDays: number | null;
  /** Rest days deliberately chosen in the last 7; a drop caused by these is not a struggle. */
  restDaysLast7: number;
}

export interface GoalAdjustmentResult {
  adjustment: GoalAdjustment;
  recommendedAmount: number;
  reason: string;
  /** Phase 1 always proposes; the learner accepts via PATCH /habits/goal. */
  autoApply: false;
}

/** 5% raise, at least +1, capped at the configured maximum % and the learner's maximum. */
export function increaseAmount(
  current: number,
  maxDailyTarget: number | null,
  rules: HabitRules = DEFAULT_HABIT_RULES,
): number {
  const suggested = Math.max(current + 1, Math.round(current * 1.05));
  const cap = Math.floor((current * (100 + rules.maximumIncreasePercent)) / 100);
  return Math.min(suggested, cap, maxDailyTarget ?? Number.POSITIVE_INFINITY);
}

/**
 * Weekly adaptive target (spec §4.4 :147-166) with all stated safeguards.
 * Rest days are added back before judging a drop, so a planned break never lowers a goal.
 */
export function adaptReadingGoal(
  input: GoalAdjustmentInput,
  rules: HabitRules = DEFAULT_HABIT_RULES,
): GoalAdjustmentResult {
  const {
    achievementsLast7,
    currentAmount,
    fixedGoal,
    maxDailyTarget,
    inactivityDays,
    restDaysLast7,
  } = input;
  const current = Math.max(1, Math.floor(currentAmount));

  // A juz is too big a step to nudge by 5% or 10%, so the Learner alone changes a juz goal.
  if (input.unit === 'juz') {
    return { adjustment: 'none', recommendedAmount: current, reason: 'juz_goal', autoApply: false };
  }

  if (fixedGoal) {
    return {
      adjustment: 'none',
      recommendedAmount: current,
      reason: 'fixed_goal',
      autoApply: false,
    };
  }

  // A long absence takes priority over the weekly band: offer a manageable restart.
  if (inactivityDays != null && inactivityDays >= INACTIVITY_BANDS.reassessFrom) {
    return {
      adjustment: 'restart',
      recommendedAmount: Math.max(1, Math.round(current * 0.5)),
      reason: 'inactivity_reassess',
      autoApply: false,
    };
  }

  // Rest days are deliberate, not a struggle (spec :166): they may only stop a
  // reduction, never inflate the "increase" band. So the increase branch uses the
  // raw achievement count, while the lower bands add rest days back as a floor.
  const withRest = achievementsLast7 + Math.max(0, restDaysLast7);

  let adjustment: GoalAdjustment;
  let reason: string;
  if (achievementsLast7 >= 6) {
    adjustment = 'increase_5';
    reason = 'consistent_6_7';
  } else if (withRest >= 4) {
    adjustment = 'maintain';
    reason = 'steady_4_5';
  } else if (withRest >= 2) {
    adjustment = 'reduce_10';
    reason = 'struggling_2_3';
  } else {
    adjustment = 'restart';
    reason = 'restart_0_1';
  }

  let recommended = current;
  if (adjustment === 'increase_5') {
    recommended = increaseAmount(current, maxDailyTarget, rules);
    // A tiny goal whose raise hits the configured cap is simply maintained.
    if (recommended <= current) {
      return {
        adjustment: 'maintain',
        recommendedAmount: current,
        reason: 'increase_capped',
        autoApply: false,
      };
    }
  } else if (adjustment === 'reduce_10') {
    recommended = Math.max(1, Math.round(current * 0.9));
  } else if (adjustment === 'restart') {
    recommended = Math.max(1, Math.round(current * 0.5));
  }

  return { adjustment, recommendedAmount: recommended, reason, autoApply: false };
}

export type RecoveryMode = 'none' | 'smaller_goal' | 'manageable_restart' | 'reassess';

export interface RecoveryResult {
  mode: RecoveryMode;
  /** Suggested smaller target, or null when no change / a full reassessment is due. */
  recommendedAmount: number | null;
  reason: string;
}

/**
 * Inactivity recovery (spec §10 :469-487). Never deletes progress; always resumes
 * due reviews gradually. Returns a description only — the caller decides presentation.
 */
export function inactivityRecovery(daysSinceLastQualifying: number | null): RecoveryResult {
  if (daysSinceLastQualifying == null || daysSinceLastQualifying <= 0) {
    return { mode: 'none', recommendedAmount: null, reason: 'active' };
  }
  if (daysSinceLastQualifying >= INACTIVITY_BANDS.reassessFrom) {
    return { mode: 'reassess', recommendedAmount: null, reason: 'missed_8_plus' };
  }
  if (daysSinceLastQualifying >= INACTIVITY_BANDS.restartFrom) {
    return { mode: 'manageable_restart', recommendedAmount: 3, reason: 'missed_4_7' };
  }
  if (daysSinceLastQualifying >= INACTIVITY_BANDS.smallerFrom) {
    return { mode: 'smaller_goal', recommendedAmount: 3, reason: 'missed_2_3' };
  }
  return { mode: 'none', recommendedAmount: null, reason: 'missed_one_day' };
}
