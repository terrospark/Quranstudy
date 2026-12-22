import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import { LIVE_STALE_MS } from './queries';
import { createRequestId, writeOrQueue } from '../sync/queue';

export type FocusTrackType =
  | 'prayer_surahs'
  | 'juz_amma'
  | 'hifz_current'
  | 'daily_portion'
  | 'custom_surah';

export type TerminologyMode = 'intuitive' | 'progressive' | 'classical';
export type FadingLevel = 0 | 1 | 2 | 3;

export interface TeacherPrefs {
  focus_track_type: FocusTrackType;
  focus_chapter: number | null;
  show_classical_terms: boolean;
  comprehension_lens_in_reader: boolean;
}

/** A word in the printed Mushaf, by its Quran Foundation location (chapter:verse:word). */
export interface MushafWordRef {
  verseKey: string;
  location: string;
}

/**
 * The next word to teach. Its Arabic and meaning are never sent here: the app shows the
 * `example` word from Quran Foundation's Mushaf data.
 */
export interface FrontierTarget {
  nodeId: string;
  example: MushafWordRef | null;
  layer: 1 | 2 | 3 | 4;
  nodeType: string;
  root: string | null;
  wazn: string | null;
  reason: 'queued_from_reader' | 'i_plus_1_unlock' | 'highest_frequency';
  unlocksAyahs: string[];
  corpusOccurrences: number;
}

export interface TeacherFeedResponse {
  prefs: TeacherPrefs;
  terminologyMode: TerminologyMode;
  focusChapters: number[];
  coverage: { knownTokens: number; totalTokens: number; percent: number };
  queuedWordCount: number;
  nextTarget: FrontierTarget | null;
  /** An ayah written on the Learner's slate on an earlier day, to read back from memory. */
  slate: { verseKey: string; writtenOn: string } | null;
}

export interface InductiveSession {
  target: FrontierTarget;
  terminologyMode: TerminologyMode;
  beats: {
    encounter: {
      ayahs: Array<{ verseKey: string; chapter: number; verse: number; highlightLocations: string[] }>;
    };
    /**
     * Pick the meaning of the word at `location`. The answer and both distractors are Quran
     * Foundation's word-by-word glosses, read live by the app; drop the drill if any two match.
     */
    drills: Array<{
      id: string;
      kind: 'meaning_in_context';
      verseKey: string;
      location: string;
      distractors: MushafWordRef[];
    }>;
    unlockAyah: {
      verseKey: string;
      chapter: number;
      verse: number;
    } | null;
    impact: {
      corpusOccurrences: number;
      unlockedAyahCount: number;
    };
  };
}

export interface SarfPatternSlot {
  wazn: string;
  verbForm: string | null;
  formLabel: string;
  lemma: string;
  occurrences: number;
  sampleArabic: string;
  sampleVerseKey: string;
  sampleLocation: string;
  sampleGloss: string | null;
}

export interface WordMorphemeSlice {
  kind: 'proclitic' | 'stem' | 'enclitic';
  arabic: string;
  tag: string;
  slot?: string;
}

export interface WordDissectorPayload {
  location: string;
  verseKey: string;
  arabic: string;
  root: string | null;
  radicals: string[];
  lemma: string | null;
  wazn: string | null;
  verbForm: string | null;
  gloss: string | null;
  slices: WordMorphemeSlice[];
}

export interface SarfForgeResponse {
  forge: {
    root: string;
    radicals: string[];
    totalOccurrences: number;
    attestedPatterns: SarfPatternSlot[];
  };
  dissectSamples: WordDissectorPayload[];
}

export interface ComprehensionPageWord {
  location: string;
  lemma: string | null;
  root: string | null;
  wazn: string | null;
  clitics: Array<{ slot: string; tag: string; arabic: string }>;
  fadingLevel: FadingLevel;
}

export interface ComprehensionPageResponse {
  page: number;
  words: ComprehensionPageWord[];
}

export interface GuestTasteSample {
  id: string;
  attribution: string;
  verseKeys: string[];
  target: {
    nodeId: string;
    arabicLabel: string;
    layer: 2;
    nodeType: string;
    gloss: string;
    root: string;
    wazn: string;
  };
  sarfPreview: {
    root: string;
    radicals: string[];
    attestedPatterns: Array<{
      wazn: string;
      formLabel: string;
      lemma: string;
      sampleArabic: string;
      sampleVerseKey: string;
      sampleGloss: string;
    }>;
  };
  lensPreview: Array<{
    location: string;
    fadingLevel: FadingLevel;
    clitics: string[];
    lemma: string;
  }>;
}

export function useGuestTasteSample() {
  return useQuery({
    queryKey: ['teacher', 'guest-sample'],
    queryFn: () => api<GuestTasteSample>('/v1/teacher/guest-sample'),
    staleTime: 24 * 60 * 60 * 1000,
  });
}

export function useTeacherFeed(learnerId: string | null) {
  return useQuery({
    queryKey: ['teacher', 'feed', learnerId],
    queryFn: ({ signal }) =>
      api<TeacherFeedResponse>(`/v1/learners/${learnerId}/teacher/feed`, { signal }),
    enabled: Boolean(learnerId),
    staleTime: LIVE_STALE_MS,
  });
}

export function useTeacherSession(learnerId: string | null, chapter?: number) {
  const qs = chapter ? `?chapter=${chapter}` : '';
  return useQuery({
    queryKey: ['teacher', 'session', learnerId, chapter ?? 'auto'],
    queryFn: ({ signal }) =>
      api<{ session: InductiveSession | null }>(
        `/v1/learners/${learnerId}/teacher/session${qs}`,
        { signal },
      ),
    enabled: Boolean(learnerId),
    staleTime: LIVE_STALE_MS,
  });
}

/** One ayah of the Al-Fātiḥah journey: done (dyed into the page), the current one, or later. */
export type JourneyAyahState = 'done' | 'current' | 'later';

export interface JourneyAyah {
  verseKey: string;
  state: JourneyAyahState;
  completedAt: string | null;
}

/** One of the short surahs recited in prayer, learnt after Al-Fātiḥah in any order (ADR 0029). */
export interface JourneySurah {
  chapter: number;
  /** False until all of Al-Fātiḥah is understood. */
  open: boolean;
  ayahs: JourneyAyah[];
  current: string | null;
}

export interface FatihahJourney {
  chapter: 1;
  ayahs: JourneyAyah[];
  /** The ayah to learn next; null once all seven are done. */
  current: string | null;
  /** Missing in a journey kept on the phone from before the prayer surahs. */
  surahs?: JourneySurah[];
}

export function useFatihahJourney(learnerId: string | null) {
  return useQuery({
    queryKey: ['teacher', 'journey', learnerId],
    queryFn: ({ signal }) =>
      api<FatihahJourney>(`/v1/learners/${learnerId}/teacher/journey`, { signal }),
    enabled: Boolean(learnerId),
    staleTime: LIVE_STALE_MS,
  });
}

/** The lesson for one Fātiḥah ayah. `session` is null when the Learner already knows every word in it. */
export function useAyahSession(learnerId: string | null, verseKey: string | null) {
  return useQuery({
    queryKey: ['teacher', 'session', learnerId, 'ayah', verseKey],
    queryFn: ({ signal }) =>
      api<{ verseKey: string; session: InductiveSession | null }>(
        `/v1/learners/${learnerId}/teacher/session?verseKey=${encodeURIComponent(verseKey!)}`,
        { signal },
      ),
    enabled: Boolean(learnerId && verseKey),
    staleTime: LIVE_STALE_MS,
  });
}

/** Marks an ayah of the journey as done. Queued offline; safe to replay. */
export function useAyahDone(learnerId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (verseKey: string) => {
      if (!learnerId) throw new Error('No learner selected');
      const requestId = createRequestId();
      const path = `/v1/learners/${learnerId}/teacher/journey/ayah-done`;
      const body = { request_id: requestId, verseKey };
      const { result } = await writeOrQueue<{ verseKey: string; done: true; current: string | null }>(
        { type: 'teacher_journey_ayah', path, method: 'POST', body, learnerId, requestId },
        () => api(path, { method: 'POST', body }),
        { verseKey, done: true as const, current: null },
      );
      return result;
    },
    onSuccess: (_r, verseKey) => {
      qc.setQueryData<FatihahJourney>(['teacher', 'journey', learnerId], (prev) =>
        prev ? markDone(prev, verseKey) : prev,
      );
      void qc.invalidateQueries({ queryKey: ['teacher', 'journey'] });
      void qc.invalidateQueries({ queryKey: ['teacher', 'feed'] });
    },
  });
}

/** The journey with one more ayah done, so the page dyes before the server answers. */
export function markDone(j: FatihahJourney, verseKey: string): FatihahJourney {
  const fatihah = settle(j.ayahs, verseKey);
  const open = fatihah.current === null;
  const surahs = j.surahs?.map((s) => {
    // Al-Fātiḥah's last ayah opens every surah at once; the Learner picks the one they recite.
    if (!open) return s;
    return { ...s, open, ...settle(s.ayahs, verseKey) };
  });
  return { ...j, ...fatihah, ...(surahs ? { surahs } : null) };
}

/** One surah's ayat with `verseKey` done: the first one not done is current, the rest wait. */
function settle(list: readonly JourneyAyah[], verseKey: string): { ayahs: JourneyAyah[]; current: string | null } {
  const done = new Set(list.filter((a) => a.state === 'done').map((a) => a.verseKey));
  done.add(verseKey);
  let current: string | null = null;
  const ayahs = list.map((a) => {
    if (done.has(a.verseKey)) {
      return { ...a, state: 'done' as const, completedAt: a.completedAt ?? new Date().toISOString() };
    }
    if (current === null) {
      current = a.verseKey;
      return { ...a, state: 'current' as const };
    }
    return { ...a, state: 'later' as const };
  });
  return { ayahs, current };
}

export function useSarfForge(learnerId: string | null, root: string | null) {
  return useQuery({
    queryKey: ['teacher', 'sarf', learnerId, root],
    queryFn: ({ signal }) =>
      api<SarfForgeResponse>(
        `/v1/learners/${learnerId}/teacher/sarf/${encodeURIComponent(root!)}`,
        { signal },
      ),
    enabled: Boolean(learnerId && root),
    staleTime: 60 * 60 * 1000,
  });
}

export function useComprehensionPage(
  learnerId: string | null,
  page: number,
  locations?: readonly string[],
  enabled = true,
) {
  const locParam =
    locations && locations.length > 0 ? `?locations=${encodeURIComponent(locations.join(','))}` : '';
  return useQuery({
    queryKey: ['teacher', 'comprehension-page', learnerId, page, locParam],
    queryFn: ({ signal }) =>
      api<ComprehensionPageResponse>(
        `/v1/learners/${learnerId}/teacher/comprehension-page/${page}${locParam}`,
        { signal },
      ),
    enabled: Boolean(learnerId && enabled && page >= 1 && page <= 604),
    staleTime: LIVE_STALE_MS,
  });
}

export function useUpdateTeacherPrefs(learnerId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: {
      focusTrackType?: FocusTrackType;
      focusChapter?: number | null;
      showClassicalTerms?: boolean;
      comprehensionLensInReader?: boolean;
    }) =>
      api<{ prefs: TeacherPrefs; terminologyMode: TerminologyMode }>(
        `/v1/learners/${learnerId}/teacher/prefs`,
        { method: 'PATCH', body: patch },
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['teacher', 'feed', learnerId] });
      void qc.invalidateQueries({ queryKey: ['teacher', 'session', learnerId] });
    },
  });
}

export interface TeacherSessionResult {
  targetNodeId: string;
  passed: boolean;
  correct: number;
  total: number;
  dueOn: string;
}

export function useCompleteTeacherSession(learnerId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      targetNodeId: string;
      verseKey: string;
      /** One result per graded occurrence of the target word in this ayah. */
      results: Array<{ location: string; correct: boolean }>;
    }) => {
      if (!learnerId) throw new Error('No learner selected');
      const requestId = createRequestId();
      const path = `/v1/learners/${learnerId}/teacher/session/complete`;
      const body = { ...input, request_id: requestId };
      const passed = input.results.every((r) => r.correct);
      const { result } = await writeOrQueue<TeacherSessionResult>(
        { type: 'teacher_session_complete', path, method: 'POST', body, learnerId, requestId },
        () => api<TeacherSessionResult>(path, { method: 'POST', body }),
        {
          targetNodeId: input.targetNodeId,
          passed,
          correct: input.results.filter((r) => r.correct).length,
          total: input.results.length,
          dueOn: new Date().toISOString().slice(0, 10),
        },
      );
      return result;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['teacher'] });
      void qc.invalidateQueries({ queryKey: ['reviews'] });
    },
  });
}

export function useQueueWordToFrontier(learnerId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { lemma: string; sourceLocation?: string }) => {
      if (!learnerId) throw new Error('No learner selected');
      const requestId = createRequestId();
      const path = `/v1/learners/${learnerId}/teacher/frontier/queue-word`;
      const body = { ...input, request_id: requestId };
      const { result } = await writeOrQueue<{ queued: boolean; lemma: string }>(
        { type: 'teacher_queue_word', path, method: 'POST', body, learnerId, requestId },
        () => api<{ queued: boolean; lemma: string }>(path, { method: 'POST', body }),
        { queued: true, lemma: input.lemma },
      );
      return result;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['teacher', 'feed', learnerId] });
      void qc.invalidateQueries({ queryKey: ['teacher', 'session', learnerId] });
    },
  });
}

export interface FragmentSnapItem {
  id: string;
  verseKey: string;
  fragmentType: string;
  label: string;
  startPos: number;
  endPos: number;
  amilBeam: { fromPos: number; toPos: number } | null;
  roleMap: Record<string, number>;
  showIkhtilafDisclosure: boolean;
  ikhtilafNote: { en?: string; ar?: string; ha?: string } | null;
}

export interface IrabSwitchboardTask {
  id: string;
  mode: 'quran_role_map';
  isNonQuranicLab: false;
  verseKey: string;
  verbPos: number;
  doerPos: number;
  receiverPos: number;
  promptKey: 'teacherIrabWhoActs';
}

export interface BalaghahNote {
  id: string;
  verse_key: string;
  device_type: string;
  contrast_arabic: string;
  explanation_en: string;
  explanation_ar: string;
  explanation_ha: string;
  consensus_status: string;
  ikhtilaf_note: { en?: string; ar?: string; ha?: string } | null;
}

export interface ArabicLabMinimalPair {
  id: string;
  mode: 'arabic_lab_sandbox';
  isNonQuranicLab: true;
  badgeKey: 'teacherArabicLabBadge';
  variantA: {
    arabic: string;
    doerWord: string;
    receiverWord: string;
    meaningEn: string;
    meaningAr: string;
    meaningHa: string;
  };
  variantB: {
    arabic: string;
    doerWord: string;
    receiverWord: string;
    meaningEn: string;
    meaningAr: string;
    meaningHa: string;
  };
}

export interface HausaCognate {
  root: string;
  hausa_word: string;
  hausa_gloss: string;
  bridge_note_ha: string;
}

export interface TutorAskResponse {
  refused: boolean;
  reason?: string;
  cacheKey?: string;
  answer: string;
  tafsirLink?: string;
  citations: Array<{ source: string; ref: string; fact: string }>;
  aiLabel: boolean;
  canReport: boolean;
  cached: boolean;
}

export function useAyahSyntax(learnerId: string | null, verseKey: string | null) {
  return useQuery({
    queryKey: ['teacher', 'ayah-syntax', learnerId, verseKey],
    queryFn: ({ signal }) =>
      api<{
        verseKey: string;
        fragments: FragmentSnapItem[];
        switchboardTasks: IrabSwitchboardTask[];
        balaghah: BalaghahNote[];
      }>(`/v1/learners/${learnerId}/teacher/ayah-syntax/${encodeURIComponent(verseKey!)}`, {
        signal,
      }),
    enabled: Boolean(learnerId && verseKey),
    staleTime: 60 * 60 * 1000,
  });
}

export function useArabicLabPairs() {
  return useQuery({
    queryKey: ['teacher', 'arabic-lab'],
    queryFn: ({ signal }) => api<{ pairs: ArabicLabMinimalPair[] }>('/v1/teacher/arabic-lab', { signal }),
    staleTime: 24 * 60 * 60 * 1000,
  });
}

export function useHausaCognate(learnerId: string | null, root: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ['teacher', 'hausa-cognate', learnerId, root],
    queryFn: ({ signal }) =>
      api<{ cognate: HausaCognate | null }>(
        `/v1/learners/${learnerId}/teacher/hausa-cognate/${encodeURIComponent(root!)}`,
        { signal },
      ),
    enabled: Boolean(enabled && learnerId && root),
    staleTime: 24 * 60 * 60 * 1000,
  });
}

export function useAskUstadh(learnerId: string | null) {
  return useMutation({
    mutationFn: (input: {
      verseKey: string;
      wordPos?: number | null;
      question: string;
      lang: 'en' | 'ar' | 'ha';
    }) =>
      api<TutorAskResponse>(`/v1/learners/${learnerId}/tutor/ask`, {
        method: 'POST',
        body: input,
      }),
  });
}

export function useReportUstadh(learnerId: string | null) {
  return useMutation({
    mutationFn: (input: {
      verseKey: string;
      wordPos?: number | null;
      cacheKey?: string | null;
      reason: string;
    }) =>
      api<{ reported: boolean }>(`/v1/learners/${learnerId}/tutor/report`, {
        method: 'POST',
        body: input,
      }),
  });
}

export function useToggleUstadhOptIn(learnerId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (optIn: boolean) =>
      api<{ aiUstadhOptIn: boolean }>(`/v1/learners/${learnerId}/tutor/opt-in`, {
        method: 'PATCH',
        body: { optIn },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['teacher', 'feed', learnerId] });
    },
  });
}

export interface SlateResult {
  verseKey: string;
  onSlate: boolean;
  washed: boolean;
}

/**
 * The slate (ADR 0009). `write` after reading an ayah back in a lesson; `recall` when reading it
 * back from memory on a later day, where `clean` (no slips) washes it.
 */
export function useSlate(learnerId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { verseKey: string; kind: 'write' | 'recall'; clean: boolean }) => {
      if (!learnerId) throw new Error('No learner selected');
      const requestId = createRequestId();
      const path = `/v1/learners/${learnerId}/teacher/slate`;
      const body = { ...input, request_id: requestId };
      const washed = input.kind === 'recall' && input.clean;
      const { result } = await writeOrQueue<SlateResult>(
        { type: 'teacher_slate', path, method: 'POST', body, learnerId, requestId },
        () => api<SlateResult>(path, { method: 'POST', body }),
        { verseKey: input.verseKey, onSlate: !washed, washed },
      );
      return result;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['teacher', 'feed'] });
    },
  });
}
