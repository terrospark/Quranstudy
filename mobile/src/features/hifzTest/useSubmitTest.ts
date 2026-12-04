import { useCallback, useEffect, useRef, useState } from 'react';
import { localDate } from '../../api/dates';
import { useHifz, useReview } from '../../api/hifz';
import { gradeAyah, reviewResultFor, type AyahTally } from './grade';

export interface SubmitView {
  status: 'idle' | 'saving' | 'saved' | 'failed';
  sent: Record<string, 'good' | 'hard'>;
  retry: () => void;
}

interface Step {
  verseKey: string;
  result: 'good' | 'hard';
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
  /** Identifies the test being sent; the same tallies keep the same id across rerenders. */
  const testId = useRef<string | null>(null);
  const plan = useRef<Step[] | null>(null);
  const done = useRef(0);
  const running = useRef(false);

  const id = learnerId && tallies ? `${learnerId}|${tallies.map((t) => `${t.verseKey}:${gradeAyah(t)}`).join(',')}` : null;
  const ready = hifz.data !== undefined;

  const run = useCallback(async () => {
    const steps = plan.current;
    if (!steps || running.current) return;
    const mine = testId.current;
    running.current = true;
    setStatus('saving');
    try {
      while (done.current < steps.length) {
        const step = steps[done.current];
        await post.current({ verseKey: step.verseKey, good: step.result === 'good' });
        done.current++;
        if (testId.current === mine) setSent((s) => ({ ...s, [step.verseKey]: step.result }));
      }
      if (testId.current === mine) setStatus('saved');
    } catch {
      if (testId.current === mine) setStatus('failed');
    } finally {
      running.current = false;
    }
  }, []);

  useEffect(() => {
    if (id !== testId.current) {
      testId.current = id;
      plan.current = null;
      done.current = 0;
      setSent({});
      setStatus('idle');
    }
    if (!id || !tallies || !hifz.data || plan.current) return;
    const byKey = new Map(hifz.data.map((a) => [a.verseKey, a]));
    const day = today ?? localDate();
    const steps: Step[] = [];
    for (const t of tallies) {
      const a = byKey.get(t.verseKey);
      const result = reviewResultFor(gradeAyah(t), a?.status, dateOnly(a?.nextReviewOn ?? null), day);
      if (result) steps.push({ verseKey: t.verseKey, result });
    }
    plan.current = steps;
    void run();
    // `tallies` is covered by `id`; a new array with the same content must not restart anything.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, ready, today, run]);

  const retry = useCallback(() => {
    if (plan.current && !running.current) void run();
  }, [run]);

  return { status, sent, retry };
}
