import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { api } from '../../../api/client';
import { useActiveLearnerId } from '../../../api/queries';
import { useLessonSession, type LessonView } from '../useLessonSession';

const asPhase = <P extends LessonView['phase']>(v: LessonView, _p: P) => v as Extract<LessonView, { phase: P }>;

jest.mock('../../../api/client', () => ({
  ApiError: class ApiError extends Error {},
  api: jest.fn(),
}));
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
});
