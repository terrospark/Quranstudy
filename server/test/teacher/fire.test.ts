import { describe, expect, it } from 'vitest';
import { applyFireCredit } from '../../src/teacher/fire.js';
import {
  computeRetrievability,
  fadingLevelFor,
  resolveTerminologyMode,
  updateBktMastery,
} from '../../src/teacher/knowledgeGraph.js';

describe('knowledgeGraph & FIRe over ts-fsrs', () => {
  it('adapts terminology by age_band and adult classical toggle', () => {
    expect(resolveTerminologyMode('under_13', true)).toBe('intuitive');
    expect(resolveTerminologyMode('13_17', true)).toBe('progressive');
    expect(resolveTerminologyMode('18_plus', false)).toBe('progressive');
    expect(resolveTerminologyMode('18_plus', true)).toBe('classical');
  });

  it('updates BKT mastery upward on correct and downward on incorrect', () => {
    const up = updateBktMastery(0.3, true);
    const down = updateBktMastery(0.6, false);
    expect(up).toBeGreaterThan(0.5);
    expect(down).toBeLessThan(0.6);
  });

  it('maps mastery to the 4-level Fading Comprehension Lens', () => {
    expect(fadingLevelFor({ retrievability: 0, reps: 0, learningState: 'unseen' })).toBe(0);
    expect(fadingLevelFor({ retrievability: 0.6, reps: 2, learningState: 'learning' })).toBe(1);
    expect(fadingLevelFor({ retrievability: 0.85, reps: 5, learningState: 'established' })).toBe(2);
    expect(fadingLevelFor({ retrievability: 0.92, reps: 10, learningState: 'mastered' })).toBe(3);
  });

  it('rejects passive exposure so exposure != recall is strictly enforced', () => {
    expect(() =>
      applyFireCredit({
        sourceAction: 'mushaf_scroll',
        prerequisites: [],
        today: '2026-12-11',
      }),
    ).toThrow(/passive exposure/i);
  });

  it('applies fractional stability boost only when R < 0.95 and skips unseen or already-fresh cards', () => {
    const staleCard = {
      stability: 5,
      difficulty: 5,
      fsrs_state: 2,
      scheduled_days: 5,
      reps: 3,
      lapses: 0,
      last_reviewed_at: '2026-12-06T00:00:00Z',
      last_reviewed_on: '2026-12-06',
      due_on: '2026-12-11',
    };
    const freshCard = {
      ...staleCard,
      last_reviewed_at: '2026-12-11T00:00:00Z',
      last_reviewed_on: '2026-12-11',
      due_on: '2026-12-16',
    };
    const unseenCard = {
      stability: null,
      difficulty: null,
      fsrs_state: null,
      scheduled_days: null,
      reps: 0,
      lapses: 0,
      last_reviewed_at: null,
      last_reviewed_on: null,
      due_on: null,
    };

    expect(computeRetrievability(staleCard, '2026-12-11')).toBeLessThan(0.95);
    expect(computeRetrievability(freshCard, '2026-12-11')).toBe(1);

    const res = applyFireCredit({
      sourceAction: 'ayah_comprehension',
      today: '2026-12-11',
      prerequisites: [
        { nodeId: 'l2:lemma:حَمْد', weight: 0.4, card: staleCard },
        { nodeId: 'l1:clitic:bi_prep', weight: 0.25, card: freshCard },
        { nodeId: 'l2:lemma:جَدِيد', weight: 0.4, card: unseenCard },
      ],
    });

    expect(res.credited).toHaveLength(1);
    expect(res.credited[0]!.nodeId).toBe('l2:lemma:حَمْد');
    expect(res.credited[0]!.stabilityAfter).toBeGreaterThan(staleCard.stability);
    expect(res.credited[0]!.dueOnAfter > '2026-12-11').toBe(true);

    expect(res.skipped).toEqual([
      { nodeId: 'l1:clitic:bi_prep', reason: 'already_fresh' },
      { nodeId: 'l2:lemma:جَدِيد', reason: 'unseen' },
    ]);
  });
});
