export type ReviewResult = 'good' | 'hard';

export interface ReviewState {
  /** Verse keys, fixed when the session starts. */
  queue: string[];
  index: number;
  /** Words uncovered with "Stuck?"; more than 0 means the Learner took help on this ayah. */
  shown: number;
  revealed: boolean;
  /**
   * The result chosen for each ayah. The entry for `pending` or `failed` is not
   * saved yet; it is kept so a retry re-sends the same result.
   */
  answered: Record<string, ReviewResult>;
  /** The ayah whose answer is being posted. */
  pending: string | null;
  /** The ayah whose answer failed to post and waits for a retry. */
  failed: string | null;
  done: boolean;
}

export type ReviewAction =
  /** "Stuck?": one more word. `total` is how many words the ayah has, undefined until it is here. */
  | { type: 'hint'; total?: number }
  | { type: 'reveal' }
  | { type: 'answer'; key: string; result: ReviewResult }
  | { type: 'answerOk'; key: string }
  | { type: 'answerFail'; key: string }
  | { type: 'retry' }
  | { type: 'close' }
  /** From the summary: the same ayat again, from the first. */
  | { type: 'restart' };

export function initialReviewState(keys: readonly string[]): ReviewState {
  const queue = [...new Set(keys)];
  return {
    queue,
    index: 0,
    shown: 0,
    revealed: false,
    answered: {},
    pending: null,
    failed: null,
    done: queue.length === 0,
  };
}

/** One post at a time: answers are ignored while one is pending or failed. */
export function reviewReducer(state: ReviewState, action: ReviewAction): ReviewState {
  if (action.type === 'restart') return state.done ? initialReviewState(state.queue) : state;
  if (state.done) return state;
  const current = state.queue[state.index];
  switch (action.type) {
    case 'hint': {
      if (state.revealed) return state;
      // Not here yet: the first word is asked for, and shows when the ayah lands.
      if (action.total === undefined) return state.shown ? state : { ...state, shown: 1 };
      const shown = Math.min(state.shown + 1, action.total);
      // The last word uncovers the ayah; one sent without its words can only be shown whole.
      return { ...state, shown: Math.max(shown, 1), revealed: shown >= action.total };
    }
    case 'reveal':
      return state.revealed ? state : { ...state, revealed: true };
    case 'answer':
      if (!state.revealed || state.pending || state.failed || action.key !== current) return state;
      return {
        ...state,
        pending: action.key,
        answered: { ...state.answered, [action.key]: action.result },
      };
    case 'answerOk': {
      if (state.pending !== action.key) return state;
      const index = state.index + 1;
      return {
        ...state,
        index,
        shown: 0,
        revealed: false,
        pending: null,
        failed: null,
        done: index >= state.queue.length,
      };
    }
    case 'answerFail':
      if (state.pending !== action.key) return state;
      return { ...state, pending: null, failed: action.key };
    case 'retry':
      if (!state.failed) return state;
      return { ...state, pending: state.failed, failed: null };
    case 'close':
      return { ...state, answered: saved(state), pending: null, failed: null, done: true };
    default:
      return state;
  }
}

/** Answers the server has confirmed. */
function saved(state: ReviewState): Record<string, ReviewResult> {
  const out: Record<string, ReviewResult> = {};
  for (const [key, result] of Object.entries(state.answered)) {
    if (key !== state.pending && key !== state.failed) out[key] = result;
  }
  return out;
}

export const goodCount = (state: ReviewState): number =>
  Object.values(saved(state)).filter((r) => r === 'good').length;

/** The saved result of each ayah in queue order; null where none is saved yet. */
export const resultsInOrder = (state: ReviewState): (ReviewResult | null)[] => {
  const done = saved(state);
  return state.queue.map((key) => done[key] ?? null);
};
