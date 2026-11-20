import { describe, expect, it } from 'vitest';
import { profileMetrics, stageCounts } from '../../src/progress/profile.js';

describe('profile analytics (pure)', () => {
  const base = {
    qualifyingDays28: 14,
    goalCompletion28d: 50,
    totalSeconds28d: 2800,
    wordsIntroduced: 30,
    wordsRetained: 12,
    correctReviews: 18,
    totalReviews: 20,
    reviewDays28: 9,
    contextScores: [40, 60, 80],
  };

  it('computes reading frequency and keeps C and G as distinct figures', () => {
    const m = profileMetrics(base);
    expect(m.readingFrequency).toBe(0.5);
    expect(m.targetCompletion).toBe(0.5);
  });

  it('averages reading seconds per qualifying day; null when never read', () => {
    expect(profileMetrics(base).avgReadingSeconds).toBe(200);
    expect(profileMetrics({ ...base, qualifyingDays28: 0 }).avgReadingSeconds).toBeNull();
  });

  it('reports null recall accuracy and contextual understanding when never assessed', () => {
    const m = profileMetrics({ ...base, totalReviews: 0, contextScores: [] });
    expect(m.recallAccuracy).toBeNull();
    expect(m.contextualUnderstanding).toBeNull();
  });

  it('rounds recall accuracy and contextual averages', () => {
    const m = profileMetrics(base);
    expect(m.recallAccuracy).toBe(0.9);
    expect(m.contextualUnderstanding).toBe(60);
  });

  it('buckets learning stages across the six spec stages', () => {
    const counts = stageCounts([
      { learning_state: 'introduced' },
      { learning_state: 'introduced' },
      { learning_state: 'mastered' },
      { learning_state: 'nonsense' },
    ]);
    expect(counts.introduced).toBe(2);
    expect(counts.mastered).toBe(1);
    expect(counts.unseen).toBe(0);
    expect(Object.keys(counts)).toHaveLength(6);
  });
});
