import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { api } from '../../../api/client';
import { useActiveLearnerId } from '../../../api/queries';
import { useLessonSession, type LessonView } from '../useLessonSession';

const asPhase = <P extends LessonView['phase']>(v: LessonView, _p: P) => v as Extract<LessonView, { phase: P }>;

jest.mock('../../../api/client', () => ({
  ApiError: class ApiError extends Error {
    status: number;
    code: string | undefined;
    constructor(status = 0, errCode?: string, message?: string) {
      super(message);
      this.status = status;
      this.code = errCode;
    }
  },
  api: jest.fn(),
}));
jest.mock('../../../sync/identity', () => ({ currentUserId: jest.fn(async () => 'U1') }));
jest.mock('../../../sync/outbox', () => ({ enqueue: jest.fn(async () => undefined) }));
jest.mock('../../grammar/MixedText', () => ({ isolateArabic: (x: string) => x }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), success: jest.fn(), warn: jest.fn(), complete: jest.fn() } }));
jest.mock('../../../api/queries', () => ({
  LIVE_STALE_MS: 30000,
  useActiveLearnerId: jest.fn(() => 'L1'),
}));

const CURRICULUM = {
  version: 1,
  stages: [{ stage: 1, title: 'Foundations', coverageLabel: '~50%', description: 'Core' }],
  lessons: [
    {
      id: 'stage1-lesson-1',
      stage: 1,
      order: 1,
      title: 'In the Name & Praise',
      arabicTitle: 'بِسْمِ اللَّهِ وَالْحَمْدُ',
      subtitle: 'Prepositions',
      estimatedMinutes: 4,
      teach: [
        {
          id: 't1',
          arabic: 'بِسْمِ',
          transliteration: 'bi-smi',
          meaning: 'In the name of',
          segments: [{ arabic: 'بِـ', role: 'preposition', gloss: 'in' }],
          grammarNote: 'Note 1',
        },
      ],
      practice: [
        {
          id: 'p1',
          prompt: 'What does بِـ mean?',
          arabic: 'بِسْمِ',
          options: ['from', 'in / with', 'upon'],
          answer: 1,
          explanation: 'بِـ means in or with.',
        },
      ],
      apply: {
        chapter: 1,
        verse: 2,
        verseKey: '1:2',
        caption: 'Al-Fātiḥah 1:2',
        translation: 'All praise is due to Allah, Lord of all the worlds.',
        words: [{ arabic: 'لِلَّهِ', gloss: 'belongs to Allah', known: true }],
      },
    },
  ],
};

describe('useLessonSession', () => {
  it('walks Teach -> Practice (with two-try reveal) -> Apply -> Complete -> Done', async () => {
    (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
    (api as jest.Mock).mockImplementation(async (path: string) => {
      if (path === '/v1/quran-lessons') return CURRICULUM;
      if (path.endsWith('/complete')) return { completedIds: ['stage1-lesson-1'] };
      return {};
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );

    const onDone = jest.fn();
    const { result } = await renderHook(() => useLessonSession({ lessonId: 'stage1-lesson-1', onDone }), { wrapper });
    await waitFor(() => expect(result.current.phase).toBe('teach'));
    await act(async () => { asPhase(result.current, 'teach').next(); });

    expect(result.current.phase).toBe('practice');
    await act(async () => { asPhase(result.current, 'practice').pick(0); });
    expect(asPhase(result.current, 'practice').canRetry).toBe(true);
    await act(async () => { asPhase(result.current, 'practice').retry(); });
    await act(async () => { asPhase(result.current, 'practice').pick(2); });
    expect(asPhase(result.current, 'practice').feedback.tone).toBe('revealed');
    expect(asPhase(result.current, 'practice').canAdvance).toBe(true);
    await act(async () => { asPhase(result.current, 'practice').next(); });

    expect(result.current.phase).toBe('apply');
    await act(async () => { asPhase(result.current, 'apply').selectWord(0); });
    expect(asPhase(result.current, 'apply').selectedWordIndex).toBe(0);
    await act(async () => { asPhase(result.current, 'apply').complete(); });

    expect(result.current.phase).toBe('done');
  });

  const finishLesson = async (curriculum: object, completeResponse: object) => {
    (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
    (api as jest.Mock).mockImplementation(async (path: string) => {
      if (path === '/v1/quran-lessons') return curriculum;
      if (path.endsWith('/complete')) return completeResponse;
      return {};
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );
    const { result } = await renderHook(() => useLessonSession({ lessonId: 'stage1-lesson-1', onDone: jest.fn() }), { wrapper });
    await waitFor(() => expect(result.current.phase).toBe('teach'));
    while (result.current.phase === 'teach') {
      await act(async () => { asPhase(result.current, 'teach').next(); });
    }
    await act(async () => { asPhase(result.current, 'practice').pick(1); });
    await act(async () => { asPhase(result.current, 'practice').next(); });
    await act(async () => { asPhase(result.current, 'apply').complete(); });
    await waitFor(() => expect(result.current.phase).toBe('done'));
    return asPhase(result.current, 'done');
  };
  const withTeach = (teach: object[]) => ({
    ...CURRICULUM,
    lessons: [{ ...CURRICULUM.lessons[0], teach }, { ...CURRICULUM.lessons[0], id: 'stage1-lesson-2', order: 2 }],
  });
  const word = CURRICULUM.lessons[0].teach[0];

  it('offline, Complete still finishes the lesson and queues the save for later', async () => {
    const { ApiError } = jest.requireMock('../../../api/client');
    const { enqueue } = jest.requireMock('../../../sync/outbox');
    (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
    (api as jest.Mock).mockImplementation(async (path: string) => {
      if (path === '/v1/quran-lessons') return CURRICULUM;
      if (path.endsWith('/complete')) throw new ApiError(0, 'offline', 'offline');
      return { completedIds: [] };
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    const { result } = await renderHook(() => useLessonSession({ lessonId: 'stage1-lesson-1', onDone: jest.fn() }), { wrapper });
    await waitFor(() => expect(result.current.phase).toBe('teach'));
    while (result.current.phase === 'teach') {
      await act(async () => { asPhase(result.current, 'teach').next(); });
    }
    await act(async () => { asPhase(result.current, 'practice').pick(1); });
    await act(async () => { asPhase(result.current, 'practice').next(); });
    await act(async () => { asPhase(result.current, 'apply').complete(); });
    await waitFor(() => expect(result.current.phase).toBe('done'));
    expect(enqueue).toHaveBeenCalledWith(
      'U1',
      expect.objectContaining({ type: 'quran_lesson_complete', path: '/v1/learners/L1/quran-lessons/stage1-lesson-1/complete' }),
    );
  });

  it('a real server error keeps the learner on Apply with the save error, and nothing is queued', async () => {
    const { ApiError } = jest.requireMock('../../../api/client');
    const { enqueue } = jest.requireMock('../../../sync/outbox');
    (enqueue as jest.Mock).mockClear();
    (api as jest.Mock).mockImplementation(async (path: string) => {
      if (path === '/v1/quran-lessons') return CURRICULUM;
      if (path.endsWith('/complete')) throw new ApiError(500, 'server', 'boom');
      return { completedIds: [] };
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    const { result } = await renderHook(() => useLessonSession({ lessonId: 'stage1-lesson-1', onDone: jest.fn() }), { wrapper });
    await waitFor(() => expect(result.current.phase).toBe('teach'));
    while (result.current.phase === 'teach') {
      await act(async () => { asPhase(result.current, 'teach').next(); });
    }
    await act(async () => { asPhase(result.current, 'practice').pick(1); });
    await act(async () => { asPhase(result.current, 'practice').next(); });
    await act(async () => { asPhase(result.current, 'apply').complete(); });
    await waitFor(() => expect(asPhase(result.current, 'apply').completeError).toBeTruthy());
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('makes up no occurrence count when neither the server nor the lesson carries one', async () => {
    const done = await finishLesson(CURRICULUM, { completedIds: ['stage1-lesson-1'] });
    expect(done.occurrences).toBeNull();
    expect(done.itemsAdded).toBeNull();
    expect(done.place).toEqual({ n: 1, total: 1, stage: 'Foundations' });
  });

  it('adds up the real counts the lesson carries, once per root', async () => {
    const done = await finishLesson(
      withTeach([
        { ...word, root: 'ح م د', rootOccurrences: 12 },
        { ...word, id: 't2', root: 'ح م د', rootOccurrences: 12 },
        { ...word, id: 't3', root: 'ر ب ب', rootOccurrences: 30 },
        { ...word, id: 't4' },
      ]),
      { completedIds: ['stage1-lesson-1'] },
    );
    expect(done.occurrences).toBe(42);
    expect(done.itemsAdded).toBeNull();
    expect(done.place).toEqual({ n: 1, total: 2, stage: 'Foundations' });
  });

  it("uses the server's numbers when it sends them", async () => {
    const done = await finishLesson(CURRICULUM, {
      completedIds: ['stage1-lesson-1'],
      impact: { corpusOccurrences: 77, rootsUnlocked: [], itemsEnrolled: 3 },
    });
    expect(done.occurrences).toBe(77);
    expect(done.itemsAdded).toBe(3);
  });

  it('says nothing was added when the server enrolled none, and shows no zero count', async () => {
    const done = await finishLesson(CURRICULUM, {
      completedIds: ['stage1-lesson-1'],
      impact: { corpusOccurrences: 0, rootsUnlocked: [], itemsEnrolled: 0 },
    });
    expect(done.occurrences).toBeNull();
    expect(done.itemsAdded).toBeNull();
  });
});
