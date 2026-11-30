import { describe, expect, it } from '@jest/globals';

jest.mock('../client', () => {
  class ApiError extends Error {}
  return { api: jest.fn(), ApiError };
});
jest.mock('../supabase', () => ({ supabase: null }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() },
}));

import { parseLearnerProfile } from '../profile';

const sample = {
  identity: {
    id: 'l1', kind: 'self', displayName: 'Reader', ageBand: '18_plus',
    level: 'reads_fluently', goal: 'daily_reading', childMode: false,
    avatarKey: null, createdAt: '2026-01-01T00:00:00Z', timezone: 'Africa/Lagos',
  },
  date: '2026-11-19',
  reading: {
    ayat_read: 12, seconds: 300, last_position: '2:5',
    chapters: [{ chapter: 2, read: 12, last_verse: 5, last_date: '2026-11-19' }],
  },
  habit: {
    goal: { unit: 'ayahs', amount: 5, fixed: false, max_daily_target: null },
    consistency_28d: 50, goal_completion_28d: 25, qualifying_days_7: 4,
    qualifying_days_28: 14, weekly_consistent: true, last_qualifying_date: '2026-11-19',
  },
  vocabulary: {
    introduced: 10, learning: 4, establishedMastered: 2, total: 4817, due: 3,
    stageCounts: { unseen: 0, introduced: 4, learning: 4, developing: 2, established: 1, mastered: 1 },
    dimensions: { recognition: 0.8, meaning: null, context: 0.5, retention: null },
  },
  hifz: { memorized: 3, learning: 2 },
  todayPlan: {
    id: 'p1', date: '2026-11-19', status: 'active', reading: { unit: 'ayahs', target: 5 },
    vocabulary: { due_reviews: 3, new_words: 2, context_exercises: 1 }, estimated_duration_minutes: 12,
  },
  analytics: {
    readingFrequency: 0.5, targetCompletion: 0.25, avgReadingSeconds: 75,
    wordsIntroduced: 10, wordsRetained: 2, recallAccuracy: null, reviewDays28: 5,
    contextualUnderstanding: 0.5,
  },
  algorithmVersion: '1.0.0',
  streak: { current: 4, longest: 9, lastCompleted: '2026-11-18', graceAvailable: true },
  activity: [
    { date: '2026-11-18', ayahsRead: 5, seconds: 300, sessions: 1, targetMet: true, restDay: false, dailyPortionCompleted: true },
    { date: '2026-11-17', ayahsRead: 0, seconds: 0, sessions: 0, targetMet: false, restDay: false, dailyPortionCompleted: false },
  ],
  hifzDetail: {
    chapters: [{ chapter: 2, learning: 3, memorized: 5 }],
    juzs: [{ juz: 1, learning: 2, memorized: 4 }],
    target: {
      scope: 'juz', juz: 1, fromChapter: null, toChapter: null,
      weeklyPace: 2, memorizedInScope: 4, thisWeek: 2, paceStatus: 'on_pace',
    },
  },
  badges: [{ badgeKey: 'first_memorized', awardedAt: '2026-11-01T00:00:00Z' }],
  lessons: [{ lessonId: 'l1', stars: 3 }],
  planHistory: [{ id: 'p0', date: '2026-11-18', status: 'done', activitiesTotal: 4, activitiesCompleted: 3 }],
  reflection: { from: '2:255', to: '' },
};

describe('Phase 5 aggregate profile parser', () => {
  it('parses identity, all progress domains and analytics', () => {
    const p = parseLearnerProfile(sample);
    expect(p).not.toBeNull();
    expect(p?.identity.displayName).toBe('Reader');
    expect(p?.reading.ayat_read).toBe(12);
    expect(p?.reading.chapters[0]).toMatchObject({ chapter: 2, lastVerse: 5 });
    expect(p?.habit?.consistency_28d).toBe(50);
    expect(p?.vocabulary.stageCounts.developing).toBe(2);
    expect(p?.vocabulary.dimensions.meaning).toBeNull(); // "not yet assessed"
    expect(p?.hifz.memorized).toBe(3);
    expect(p?.todayPlan?.vocabulary.dueReviews).toBe(3);
    expect(p?.todayPlan?.estimatedDurationMinutes).toBe(12); // server snake_case
    expect(p?.analytics.targetCompletion).toBe(0.25);
    expect(p?.analytics.recallAccuracy).toBeNull();
    expect(p?.algorithmVersion).toBe('1.0.0');
    expect(p?.streak.current).toBe(4);
    expect(p?.activity).toHaveLength(2);
    expect(p?.activity[1].dailyPortionCompleted).toBe(false);
    expect(p?.hifzDetail.chapters[0].memorized).toBe(5);
    expect(p?.hifzDetail.target?.paceStatus).toBe('on_pace');
    expect(p?.badges[0].badgeKey).toBe('first_memorized');
    expect(p?.lessons[0].stars).toBe(3);
    expect(p?.planHistory[0].activitiesCompleted).toBe(3);
    expect(p?.reflection.from).toBe('2:255');
  });

  it('keeps C and G as separate figures', () => {
    const p = parseLearnerProfile(sample);
    expect(p?.habit?.consistency_28d).not.toBe(p?.habit?.goal_completion_28d);
  });

  it('returns null for missing or malformed payloads', () => {
    expect(parseLearnerProfile(null)).toBeNull();
    expect(parseLearnerProfile({})).toBeNull();
    expect(parseLearnerProfile({ identity: {} })).not.toBeNull(); // tolerant: defaults applied
  });
});
