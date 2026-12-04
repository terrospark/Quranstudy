import { useCallback, useEffect, useRef, useState } from 'react';
import { localDate } from '../../api/dates';
import { useHifz, useReview } from '../../api/hifz';
import { createRequestId } from '../../sync/queue';
import { gradeAyah, reviewResultFor, type AyahTally } from './grade';

export interface SubmitView {
  status: 'idle' | 'saving' | 'saved' | 'failed';
  sent: Record<string, 'good' | 'hard'>;
  retry: () => void;
}

interface Step {
  verseKey: string;
  result: 'good' | 'hard';
  /** Made when the test is planned and kept for every retry, so the server never counts an ayah twice. */
  requestId: string;
}

interface Run {
  id: string | null;
  steps: Step[] | null;
  done: number;
}

/** The date part of a YYYY-MM-DD string or an ISO timestamp; reviewResultFor compares dates as strings. */
const dateOnly = (v: string | null): string | null => (v ? (/^\d{4}-\d{2}-\d{2}/.exec(v)?.[0] ?? null) : null);

/**
 * Posts once per ayah, in order, one at a time, through useReview; reads status and due date from
 * useHifz(learnerId). The results are fixed once, when the Hifz list first arrives for a test, so a
 * retry (or a refetch after an earlier post) can never change what an ayah is sent as.
 */
export function useSubmitTest(
  learnerId: string | null,
  tallies: AyahTally[] | null,
  today?: string,
): SubmitView {
  const hifz = useHifz(learnerId);
  const { mutateAsync } = useReview(learnerId);
  const post = useRef(mutateAsync);
  useEffect(() => {
    post.current = mutateAsync;
  }, [mutateAsync]);

  const [status, setStatus] = useState<SubmitView['status']>('idle');
  const [sent, setSent] = useState<SubmitView['sent']>({});
  /** The test being sent; the same tallies keep the same id across rerenders. */
  const current = useRef<Run>({ id: null, steps: null, done: 0 });
  const running = useRef(false);

  const id = learnerId && tallies ? `${learnerId}|${tallies.map((t) => `${t.verseKey}:${gradeAyah(t)}`).join(',')}` : null;
  const ready = hifz.data !== undefined;

  const run = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    try {
      // One pass per test: a run stops as soon as the tallies change under it, and the loop then
      // carries on with the new test (whose own start was refused while this one was running).
      for (let mine = current.current; mine.steps; mine = current.current) {
        const steps = mine.steps;
        setStatus('saving');
        try {
          while (mine.done < steps.length && current.current === mine) {
            const step = steps[mine.done];
            await post.current({ verseKey: step.verseKey, good: step.result === 'good', requestId: step.requestId });
            mine.done++;
            if (current.current === mine) setSent((s) => ({ ...s, [step.verseKey]: step.result }));
          }
          if (current.current === mine) setStatus('saved');
        } catch {
          if (current.current === mine) {
            setStatus('failed');
            return;
          }
        }
        if (current.current === mine) return;
      }
    } finally {
      running.current = false;
    }
  }, []);

  useEffect(() => {
    if (id !== current.current.id) {
      current.current = { id, steps: null, done: 0 };
      setSent({});
      setStatus('idle');
    }
    if (!id || !tallies || !hifz.data || current.current.steps) return;
    const byKey = new Map(hifz.data.map((a) => [a.verseKey, a]));
    const day = today ?? localDate();
    const steps: Step[] = [];
    for (const t of tallies) {
      const a = byKey.get(t.verseKey);
      const result = reviewResultFor(gradeAyah(t), a?.status, dateOnly(a?.nextReviewOn ?? null), day);
      if (result) steps.push({ verseKey: t.verseKey, result, requestId: createRequestId() });
    }
    current.current.steps = steps;
    void run();
    // `tallies` is covered by `id`; a new array with the same content must not restart anything.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, ready, today, run]);

  const refetch = hifz.refetch;
  const retry = useCallback(() => {
    // No plan means the Hifz list never arrived: ask for it again; the effect then plans and posts.
    if (!current.current.steps) void refetch();
    else void run();
  }, [run, refetch]);

  // Without the Hifz list there is nothing to post, which the learner should be able to retry.
  const view = status === 'idle' && id && hifz.isError ? 'failed' : status;

  return { status: view, sent, retry };
}
