import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { copy } from "../copy";
import { useReaderSettings } from "../features/reader/readerSettings";
import { haptics } from "../haptics";
import { createRequestId, writeOrQueue } from "../sync/queue";
import { ApiError, api } from "./client";
import type { MonthGrid } from "../features/hifzProfile/hijriMonth";
import { parseHifzProfile, parseVerse } from "./parse";
import { LIVE_STALE_MS, localDate } from "./queries";
import type {
  Chapter,
  HifzProfile,
  HifzSummary,
  ProgressCount,
  Verse,
} from "./types";

export type { HifzProfile };

export type AyahStatus = "new" | "learning" | "memorized";

export interface AyahProgress {
  verseKey: string;
  chapter: number;
  juz: number;
  status: AyahStatus;
  nextReviewOn: string | null;
}

export interface Target {
  scope: "juz" | "surahs";
  juz: number | null;
  fromChapter: number | null;
  toChapter: number | null;
  weeklyPace: number | null;
}

export interface TargetProgress {
  total: number;
  memorized: number;
  thisWeek: number;
  paceStatus: "on_pace" | "behind" | null;
}

export interface TargetState {
  target: Target | null;
  progress: TargetProgress | null;
}

export interface SetStatusInput {
  status: AyahStatus;
  items: { verseKey: string; juz: number }[];
}

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const objs = (v: unknown): Json[] => (Array.isArray(v) ? v.filter(isObj) : []);
const num = (v: unknown, fallback = 0): number =>
  typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : fallback;
const numOrNull = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : null;

const STATUSES: readonly AyahStatus[] = ["new", "learning", "memorized"];

/** Tapping an ayah cycles new -> learning -> memorized -> new. */
export const nextStatus = (s: AyahStatus): AyahStatus =>
  STATUSES[(STATUSES.indexOf(s) + 1) % STATUSES.length];

export function parseAyahProgress(json: unknown): AyahProgress {
  const j = isObj(json) ? json : {};
  // The due list carries no status; Flutter treats a missing one as memorized.
  const status =
    STATUSES.find((s) => s === j.status) ??
    (j.status == null ? "memorized" : "new");
  return {
    verseKey: typeof j.verse_key === "string" ? j.verse_key : "",
    chapter: num(j.chapter),
    juz: num(j.juz),
    status,
    nextReviewOn:
      typeof j.next_review_on === "string" ? j.next_review_on : null,
  };
}

function parseTarget(json: unknown): Target {
  const j = isObj(json) ? json : {};
  return {
    scope: j.scope === "juz" ? "juz" : "surahs",
    juz: numOrNull(j.juz),
    fromChapter: numOrNull(j.from_chapter),
    toChapter: numOrNull(j.to_chapter),
    weeklyPace: numOrNull(j.weekly_pace),
  };
}

export function parseTargetState(json: unknown): TargetState {
  const j = isObj(json) ? json : {};
  if (!isObj(j.target)) return { target: null, progress: null };
  const p = isObj(j.progress) ? j.progress : {};
  return {
    target: parseTarget(j.target),
    progress: {
      total: num(p.total),
      memorized: num(p.memorized),
      thisWeek: num(p.this_week),
      paceStatus:
        p.pace_status === "on_pace" || p.pace_status === "behind"
          ? p.pace_status
          : null,
    },
  };
}

/** 'Juz 30', 'Surah Al-Mulk', 'Al-Mulk to An-Nas', or surah numbers while names are not loaded. */
export function targetLabel(t: Target, chapters: Chapter[]): string {
  if (t.scope === "juz") return copy.targetJuz(t.juz ?? 0);
  const name = (id: number | null) =>
    chapters.find((c) => c.id === id)?.nameSimple;
  const from = name(t.fromChapter);
  const to = name(t.toChapter);
  if (!from || !to)
    return copy.targetSurahs(
      copy.surahNumber(t.fromChapter ?? 0),
      copy.surahNumber(t.toChapter ?? 0),
    );
  return t.fromChapter === t.toChapter
    ? copy.targetSurah(from)
    : copy.targetSurahs(from, to);
}

export const listKey = (id: string | null) => ["hifz", id];
export const dueKey = (id: string | null) => ["hifz-due", id];
export const summaryKey = (id: string | null) => ["hifz-summary", id];
const targetKey = (id: string | null) => ["hifz-target", id];
export const profileKey = (id: string | null) => ["hifz-profile", id];

const noLearner = () =>
  new ApiError(0, "no_learner", "Choose a learner first.");

export const hifzListPath = (learnerId: string) => `/v1/learners/${learnerId}/hifz`;

export const hifzListQuery = (learnerId: string | null) => ({
  queryKey: listKey(learnerId),
  enabled: !!learnerId,
  queryFn: async ({ signal }: { signal: AbortSignal }): Promise<AyahProgress[]> => {
    const body = await api<Json>(hifzListPath(learnerId!), { signal });
    return objs(body?.ayahs).map(parseAyahProgress);
  },
});

export const useHifz = (learnerId: string | null) => useQuery<AyahProgress[]>(hifzListQuery(learnerId));

export const hifzDuePath = (learnerId: string) => `/v1/learners/${learnerId}/hifz/due?date=${localDate()}`;

export const hifzDueQuery = (learnerId: string | null) => ({
    queryKey: dueKey(learnerId),
    staleTime: LIVE_STALE_MS,
    enabled: !!learnerId,
    queryFn: async ({ signal }: { signal: AbortSignal }): Promise<AyahProgress[]> => {
      const body = await api<Json>(hifzDuePath(learnerId!), { signal });
      return objs(body?.due).map(parseAyahProgress);
    },
  });

export const useHifzDue = (learnerId: string | null) => useQuery<AyahProgress[]>(hifzDueQuery(learnerId));

/** Your journey for one month: practice days, strength and milestones. */
export const useHifzProfile = (
  learnerId: string | null,
  month: MonthGrid | null,
) =>
  useQuery<HifzProfile>({
    queryKey: [...profileKey(learnerId), month?.from, month?.to],
    staleTime: LIVE_STALE_MS,
    enabled: !!learnerId && !!month,
    queryFn: async ({ signal }) =>
      parseHifzProfile(
        await api(
          `/v1/learners/${learnerId}/hifz/profile?date=${localDate()}&from=${month!.from}&to=${month!.to}`,
          { signal },
        ),
      ),
  });

/** Moves one ayah between status buckets in a summary's per-chapter and per-juz counts. */
function moveCount(
  map: Record<number, ProgressCount>,
  key: number,
  from: AyahStatus,
  to: AyahStatus,
) {
  const cur = map[key] ?? {
    key,
    learning: 0,
    memorized: 0,
    lastReviewedAt: null,
  };
  const next = { ...cur };
  if (from === "learning") next.learning = Math.max(0, next.learning - 1);
  if (from === "memorized") next.memorized = Math.max(0, next.memorized - 1);
  if (to === "learning") next.learning += 1;
  if (to === "memorized") next.memorized += 1;
  map[key] = next;
}

export function useSetAyahStatus(learnerId: string | null) {
  const qc = useQueryClient();
  const mutationKey = ["setAyahStatus", learnerId];
  return useMutation({
    mutationKey,
    mutationFn: async ({ status, items }: SetStatusInput) => {
      if (!learnerId) throw noLearner();
      await api(`/v1/learners/${learnerId}/hifz`, {
        method: "POST",
        body: {
          status,
          date: localDate(),
          items: items.map((i) => ({ verse_key: i.verseKey, juz: i.juz })),
        },
      });
    },
    onMutate: async ({ status, items }: SetStatusInput) => {
      await Promise.all([
        qc.cancelQueries({ queryKey: listKey(learnerId) }),
        qc.cancelQueries({ queryKey: summaryKey(learnerId) }),
      ]);
      const previousList = qc.getQueryData<AyahProgress[]>(listKey(learnerId));
      const previousSummary = qc.getQueryData<HifzSummary>(
        summaryKey(learnerId),
      );
      const before = new Map(
        (previousList ?? []).map((a) => [a.verseKey, a.status]),
      );

      if (previousList) {
        const byKey = new Map(previousList.map((a) => [a.verseKey, a]));
        for (const i of items) {
          const old = byKey.get(i.verseKey);
          byKey.set(i.verseKey, {
            verseKey: i.verseKey,
            chapter: old?.chapter ?? (Number(i.verseKey.split(":")[0]) || 0),
            juz: i.juz,
            status,
            nextReviewOn: old?.nextReviewOn ?? null,
          });
        }
        qc.setQueryData<AyahProgress[]>(listKey(learnerId), [
          ...byKey.values(),
        ]);
      }
      // Counts move by comparing with the cached list, so without it they would drift.
      if (previousList && previousSummary) {
        const chapters = { ...previousSummary.chapters };
        const juzs = { ...previousSummary.juzs };
        for (const i of items) {
          const from = before.get(i.verseKey) ?? "new";
          moveCount(
            chapters,
            Number(i.verseKey.split(":")[0]) || 0,
            from,
            status,
          );
          moveCount(juzs, i.juz, from, status);
        }
        const sum = (k: "memorized" | "learning") =>
          Object.values(chapters).reduce((s, c) => s + c[k], 0);
        qc.setQueryData<HifzSummary>(summaryKey(learnerId), {
          memorized: sum("memorized"),
          learning: sum("learning"),
          chapters,
          juzs,
        });
      }
      return { previousList, previousSummary };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previousList)
        qc.setQueryData(listKey(learnerId), ctx.previousList);
      if (ctx?.previousSummary)
        qc.setQueryData(summaryKey(learnerId), ctx.previousSummary);
      void haptics.warn();
    },
    // Only the last of several overlapping taps refetches, so an earlier failure's
    // rollback snapshot can never be the final state.
    onSettled: () => {
      if (qc.isMutating({ mutationKey }) !== 1) return;
      void qc.invalidateQueries({ queryKey: listKey(learnerId) });
      void qc.invalidateQueries({ queryKey: summaryKey(learnerId) });
      void qc.invalidateQueries({ queryKey: targetKey(learnerId) });
      void qc.invalidateQueries({ queryKey: dueKey(learnerId) });
      void qc.invalidateQueries({ queryKey: ["reviews-due", learnerId] });
      void qc.invalidateQueries({ queryKey: profileKey(learnerId) });
    },
  });
}

export function useReview(learnerId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    // `requestId` lets a caller that may send the same review again (a retry) keep one id for it,
    // so the server counts it once; without it each call is a new review.
    mutationFn: async ({
      verseKey,
      good,
      requestId = createRequestId(),
    }: {
      verseKey: string;
      good: boolean;
      requestId?: string;
    }) => {
      if (!learnerId) throw noLearner();
      const path = `/v1/learners/${learnerId}/hifz/${verseKey}/review`;
      const body = {
        result: good ? "good" : "hard",
        date: localDate(),
        request_id: requestId,
      };
      await writeOrQueue(
        {
          type: "hifz_review",
          path,
          method: "POST",
          body,
          learnerId,
          requestId,
        },
        () => api(path, { method: "POST", body }),
        null, // the due list refreshes on reconnect; no local state to fabricate
      );
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: dueKey(learnerId) });
      void qc.invalidateQueries({ queryKey: ["reviews-due", learnerId] });
      void qc.invalidateQueries({ queryKey: listKey(learnerId) });
      void qc.invalidateQueries({ queryKey: summaryKey(learnerId) });
      void qc.invalidateQueries({ queryKey: profileKey(learnerId) });
    },
  });
}

export const useTarget = (learnerId: string | null) =>
  useQuery<TargetState>({
    queryKey: targetKey(learnerId),
    staleTime: LIVE_STALE_MS,
    enabled: !!learnerId,
    queryFn: async ({ signal }) =>
      parseTargetState(
        await api(`/v1/learners/${learnerId}/hifz/target`, { signal }),
      ),
  });

export function useSaveTarget(learnerId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (t: Target) => {
      if (!learnerId) throw noLearner();
      const body: Json = { scope: t.scope };
      if (t.juz !== null) body.juz = t.juz;
      if (t.fromChapter !== null) body.from_chapter = t.fromChapter;
      if (t.toChapter !== null) body.to_chapter = t.toChapter;
      if (t.weeklyPace !== null) body.weekly_pace = t.weeklyPace;
      return parseTargetState(
        await api(`/v1/learners/${learnerId}/hifz/target`, {
          method: "PUT",
          body,
        }),
      );
    },
    onSuccess: (state) => qc.setQueryData(targetKey(learnerId), state),
  });
}

export function useClearTarget(learnerId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      if (!learnerId) throw noLearner();
      await api(`/v1/learners/${learnerId}/hifz/target`, { method: "DELETE" });
    },
    onSuccess: () => {
      qc.setQueryData<TargetState>(targetKey(learnerId), {
        target: null,
        progress: null,
      });
      void qc.invalidateQueries({ queryKey: targetKey(learnerId) });
    },
  });
}

/** One verse by key ("67:1"), seeded from the reader's cached chapter when it is loaded. */
export const verseQuery = (
  qc: QueryClient,
  key: string | null,
  translationId: number,
) =>
  queryOptions<Verse>({
    queryKey: ["verse", key, translationId],
    enabled: !!key,
    staleTime: Infinity,
    initialData: () =>
      qc
        .getQueryData<Verse[]>([
          "verses",
          Number(key?.split(":")[0]) || 0,
          translationId,
        ])
        ?.find((v) => v.verseKey === key),
    queryFn: async ({ signal }) => {
      const body = await api<Json>(
        `/v1/content/verses/${key}?language=en&translations=${translationId}`,
        { signal },
      );
      return parseVerse(isObj(body?.verse) ? body.verse : body);
    },
  });

export function useVerseByKey(key: string | null) {
  const qc = useQueryClient();
  const translationId = useReaderSettings((s) => s.translationId);
  return useQuery(verseQuery(qc, key, translationId));
}
