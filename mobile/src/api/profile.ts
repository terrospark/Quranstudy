// QHVLE Phase 5 — one-call aggregate learner profile (thin client; the server owns all
// computation). Tolerant parsers render "not yet assessed" instead of crashing on nulls.
import { useQuery } from '@tanstack/react-query';
import { api } from './client';
import { LIVE_STALE_MS } from './queries';
import type {
  ChapterRead,
  LearnerProfile,
  ProfileActivityDay,
  ProfileAnalytics,
  ProfileHabit,
  ProfileVocabulary,
} from './types';

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const obj = (v: unknown): Record<string, unknown> => (isObj(v) ? v : {});
const int = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : fallback);
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const num = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 1000) / 1000 : null;

export const PROFILE_KEY = (learnerId: string | null) => ['learner-profile', learnerId] as const;

function parseChapters(v: unknown): ChapterRead[] {
  if (!Array.isArray(v)) return [];
  return v.filter(isObj).map((c) => ({
    chapter: int(c.chapter),
    read: int(c.read),
    lastVerse: int(c.last_verse),
    lastDate: str(c.last_date),
  }));
}

function parseHabit(v: unknown): ProfileHabit | null {
  if (!isObj(v) || !isObj(v.goal)) return null;
  const goal = v.goal;
  return {
    goal: {
      unit: str(goal.unit, 'ayahs'),
      amount: int(goal.amount, 1),
      fixed: goal.fixed === true,
      max_daily_target: typeof goal.max_daily_target === 'number' ? int(goal.max_daily_target) : null,
    },
    consistency_28d: int(v.consistency_28d),
    goal_completion_28d: int(v.goal_completion_28d),
    qualifying_days_7: int(v.qualifying_days_7),
    qualifying_days_28: int(v.qualifying_days_28),
    weekly_consistent: v.weekly_consistent === true,
    last_qualifying_date: typeof v.last_qualifying_date === 'string' ? v.last_qualifying_date : null,
  };
}

function parseVocabulary(v: unknown): ProfileVocabulary {
  const o = obj(v);
  const stageCounts = obj(o.stageCounts);
  const dims = obj(o.dimensions);
  return {
    introduced: int(o.introduced),
    learning: int(o.learning),
    establishedMastered: int(o.establishedMastered),
    total: int(o.total),
    due: int(o.due),
    stageCounts: Object.fromEntries(Object.entries(stageCounts).map(([k, n]) => [k, int(n)])),
    dimensions: {
      recognition: num(dims.recognition),
      meaning: num(dims.meaning),
      context: num(dims.context),
      retention: num(dims.retention),
    },
  };
}

function parseAnalytics(v: unknown): ProfileAnalytics {
  const a = obj(v);
  return {
    readingFrequency: num(a.readingFrequency) ?? 0,
    targetCompletion: num(a.targetCompletion) ?? 0,
    avgReadingSeconds: num(a.avgReadingSeconds),
    wordsIntroduced: int(a.wordsIntroduced),
    wordsRetained: int(a.wordsRetained),
    recallAccuracy: num(a.recallAccuracy),
    reviewDays28: int(a.reviewDays28),
    contextualUnderstanding: num(a.contextualUnderstanding),
  };
}

export function parseLearnerProfile(json: unknown): LearnerProfile | null {
  if (!isObj(json) || !isObj(json.identity)) return null;
  const id = obj(json.identity);
  const reading = obj(json.reading);
  const hifz = obj(json.hifz);
  const plan = json.todayPlan;
  return {
    identity: {
      id: str(id.id),
      kind: str(id.kind),
      displayName: str(id.displayName, 'Learner'),
      ageBand: typeof id.ageBand === 'string' ? id.ageBand : null,
      level: typeof id.level === 'string' ? id.level : null,
      goal: typeof id.goal === 'string' ? id.goal : null,
      childMode: id.childMode === true,
      avatarKey: typeof id.avatarKey === 'string' ? id.avatarKey : null,
      createdAt: str(id.createdAt),
      timezone: typeof id.timezone === 'string' ? id.timezone : null,
    },
    date: str(json.date),
    reading: {
      ayat_read: int(reading.ayat_read),
      seconds: int(reading.seconds),
      chapters: parseChapters(reading.chapters),
      last_position: typeof reading.last_position === 'string' ? reading.last_position : null,
    },
    habit: parseHabit(json.habit),
    vocabulary: parseVocabulary(json.vocabulary),
    hifz: { memorized: int(hifz.memorized), learning: int(hifz.learning) },
    todayPlan: isObj(plan)
      ? {
          id: str(plan.id),
          date: str(plan.date),
          status: str(plan.status, 'active'),
          reading: plan.reading,
          vocabulary: {
            dueReviews: int(obj(plan.vocabulary).due_reviews),
            newWords: int(obj(plan.vocabulary).new_words),
            contextExercises: int(obj(plan.vocabulary).context_exercises),
          },
          estimatedDurationMinutes:
            typeof plan.estimated_duration_minutes === 'number'
              ? int(plan.estimated_duration_minutes)
              : typeof plan.estimatedDurationMinutes === 'number'
                ? int(plan.estimatedDurationMinutes)
                : null,
        }
      : null,
    analytics: parseAnalytics(json.analytics),
    algorithmVersion: str(json.algorithmVersion),
    streak: {
      current: int(obj(json.streak).current),
      longest: int(obj(json.streak).longest),
      lastCompleted: typeof obj(json.streak).lastCompleted === 'string' ? str(obj(json.streak).lastCompleted) : null,
      graceAvailable: obj(json.streak).graceAvailable === true,
    },
    activity: parseActivity(json.activity),
    hifzDetail: parseHifzDetail(json.hifzDetail),
    badges: (Array.isArray(json.badges) ? json.badges : []).filter(isObj).map((b) => ({
      badgeKey: str(b.badgeKey),
      awardedAt: str(b.awardedAt),
    })),
    lessons: (Array.isArray(json.lessons) ? json.lessons : []).filter(isObj).map((l) => ({
      lessonId: str(l.lessonId),
      stars: int(l.stars),
    })),
    planHistory: (Array.isArray(json.planHistory) ? json.planHistory : []).filter(isObj).map((p) => ({
      id: str(p.id),
      date: str(p.date),
      status: str(p.status),
      activitiesTotal: int(p.activitiesTotal),
      activitiesCompleted: int(p.activitiesCompleted),
    })),
    reflection: {
      from: str(obj(json.reflection).from),
      to: str(obj(json.reflection).to),
    },
  };
}

function parseActivity(v: unknown): ProfileActivityDay[] {
  if (!Array.isArray(v)) return [];
  return v.filter(isObj).map((d) => ({
    date: str(d.date),
    ayahsRead: int(d.ayahsRead),
    seconds: int(d.seconds),
    sessions: int(d.sessions),
    targetMet: d.targetMet === true,
    restDay: d.restDay === true,
    dailyPortionCompleted: d.dailyPortionCompleted === true,
  }));
}

function parseHifzDetail(v: unknown): LearnerProfile['hifzDetail'] {
  const o = obj(v);
  const chapters = (Array.isArray(o.chapters) ? o.chapters : []).filter(isObj).map((c) => ({
    chapter: int(c.chapter), learning: int(c.learning), memorized: int(c.memorized),
  }));
  const juzs = (Array.isArray(o.juzs) ? o.juzs : []).filter(isObj).map((j) => ({
    juz: int(j.juz), learning: int(j.learning), memorized: int(j.memorized),
  }));
  const t = obj(o.target);
  const target: LearnerProfile['hifzDetail']['target'] = o.target && isObj(o.target)
    ? {
        scope: t.scope === 'juz' || t.scope === 'surahs' ? (t.scope as 'juz' | 'surahs') : null,
        juz: typeof t.juz === 'number' ? int(t.juz) : null,
        fromChapter: typeof t.fromChapter === 'number' ? int(t.fromChapter) : null,
        toChapter: typeof t.toChapter === 'number' ? int(t.toChapter) : null,
        weeklyPace: typeof t.weeklyPace === 'number' ? int(t.weeklyPace) : null,
        memorizedInScope: int(t.memorizedInScope),
        thisWeek: int(t.thisWeek),
        paceStatus: t.paceStatus === 'on_pace' || t.paceStatus === 'behind' ? (t.paceStatus as 'on_pace' | 'behind') : null,
      }
    : null;
  return { chapters, juzs, target };
}

export function useLearnerProfile(learnerId: string | null, date?: string) {
  return useQuery<LearnerProfile | null>({
    queryKey: [...PROFILE_KEY(learnerId), date ?? 'today'] as const,
    enabled: !!learnerId,
    staleTime: LIVE_STALE_MS,
    queryFn: async () => {
      const suffix = date ? `?date=${encodeURIComponent(date)}` : '';
      const json = await api(`/v1/learners/${learnerId}/profile${suffix}`);
      return parseLearnerProfile(json);
    },
  });
}
