import { renderHook } from '@testing-library/react-native';
import { useActiveLearnerId, useMe } from '../../../api/queries';
import { useQuranLessonProgress, useQuranLessons } from '../../../api/quranLessons';
import { useVocabSummary } from '../../../api/vocab';
import { useLearnPath } from '../useLearnPath';

jest.mock('../../../api/queries', () => ({ useActiveLearnerId: jest.fn(), useMe: jest.fn() }));
jest.mock('../../../api/quranLessons', () => ({ useQuranLessons: jest.fn(), useQuranLessonProgress: jest.fn() }));
jest.mock('../../../api/vocab', () => ({ useVocabSummary: jest.fn() }));

const lesson = (id: string, stage: number, order: number) => ({
  id,
  stage,
  order,
  title: id,
  arabicTitle: '',
  subtitle: '',
  estimatedMinutes: 4,
  teach: [],
  practice: [],
});
const data = {
  version: 1,
  stages: [{ stage: 1, title: 'Foundations', coverageLabel: '~50%', description: '' }],
  lessons: [lesson('a', 1, 1), lesson('b', 1, 2)],
};
const refetchCurriculum = jest.fn();
const refetchProgress = jest.fn();

function set(curriculum: object, progress: object = { data: { completedIds: [] } }, due?: number) {
  (useQuranLessons as jest.Mock).mockReturnValue({ refetch: refetchCurriculum, isError: false, ...curriculum });
  (useQuranLessonProgress as jest.Mock).mockReturnValue({ refetch: refetchProgress, isError: false, ...progress });
  (useVocabSummary as jest.Mock).mockReturnValue({ data: due === undefined ? undefined : { due } });
}

beforeEach(() => {
  jest.clearAllMocks();
  (useActiveLearnerId as jest.Mock).mockReturnValue('l1');
  (useMe as jest.Mock).mockReturnValue({ isLoading: false });
});

it('is loading until the curriculum arrives', async () => {
  set({ data: undefined });
  const { result } = await renderHook(() => useLearnPath());
  expect(result.current).toMatchObject({ status: 'loading', path: null });
});

it('is loading while a signed-in learner has no progress yet, so no lesson is guessed as next', async () => {
  set({ data }, { data: undefined });
  const { result } = await renderHook(() => useLearnPath());
  expect(result.current).toMatchObject({ status: 'loading', path: null });
});

it('reports an error and retries the curriculum', async () => {
  set({ data: undefined, isError: true });
  const { result } = await renderHook(() => useLearnPath());
  expect(result.current).toMatchObject({ status: 'error', path: null });
  result.current.retry();
  expect(refetchCurriculum).toHaveBeenCalledTimes(1);
});

it('is ready with the path and the next lesson from progress', async () => {
  set({ data }, { data: { completedIds: ['a'] } }, 3);
  const { result } = await renderHook(() => useLearnPath());
  expect(result.current.status).toBe('ready');
  expect(result.current.progressKnown).toBe(true);
  expect(result.current.path).toMatchObject({ stageCount: 1, lessonCount: 2, nextLessonId: 'b' });
  expect(result.current.dueCount).toBe(3);
});

it('shows the path with nothing marked next when progress failed to load', async () => {
  set({ data }, { data: undefined, isError: true });
  const { result } = await renderHook(() => useLearnPath());
  expect(result.current.status).toBe('ready');
  expect(result.current.progressKnown).toBe(false);
  expect(result.current.path?.nextLessonId).toBeNull();
  expect(result.current.path?.stages[0]?.lessons.some((l) => l.isNext)).toBe(false);
  result.current.retry();
  expect(refetchProgress).toHaveBeenCalledTimes(1);
});

it('offers a guest the first lesson without waiting for progress', async () => {
  (useActiveLearnerId as jest.Mock).mockReturnValue(null);
  set({ data }, { data: undefined });
  const { result } = await renderHook(() => useLearnPath());
  expect(result.current.status).toBe('ready');
  expect(result.current.path?.nextLessonId).toBe('a');
});

it('treats a curriculum with no lessons as a failed load that can be retried, never an empty path', async () => {
  set({ data: { version: 1, stages: [], lessons: [] } });
  const { result } = await renderHook(() => useLearnPath());
  expect(result.current).toMatchObject({ status: 'error', path: null, dueCount: 0 });
  result.current.retry();
  expect(refetchCurriculum).toHaveBeenCalledTimes(1);
});

it('waits for the profile before deciding there is no learner, so a returning learner is never shown as new', async () => {
  (useActiveLearnerId as jest.Mock).mockReturnValue(null);
  (useMe as jest.Mock).mockReturnValue({ isLoading: true });
  set({ data }, { data: undefined });
  const { result } = await renderHook(() => useLearnPath());
  expect(result.current).toMatchObject({ status: 'loading', path: null });
});
