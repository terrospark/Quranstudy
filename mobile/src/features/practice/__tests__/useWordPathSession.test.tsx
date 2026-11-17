import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useWordPathSession } from '../useWordPathSession';
import {
  createReviewRequestId,
  useReviewWord,
  useStartWord,
  useVocabDue,
  useWordPath,
} from '../../../api/vocab';
import { useActiveLearnerId, useVerses } from '../../../api/queries';
import { useAyahRoots, useRoot } from '../../../api/roots';

jest.mock('../../../api/queries', () => ({
  useActiveLearnerId: jest.fn(() => 'learner-1'),
  useVerses: jest.fn(() => ({
    data: [{ verseKey: '2:1', words: [{ location: '2:1:1', charType: 'word' }], translations: [] }],
    isLoading: false,
    error: null,
    refetch: jest.fn(),
  })),
}));

jest.mock('../../../api/roots', () => ({
  useAyahRoots: jest.fn(() => ({ data: [{ location: '2:1:1', lemma: 'كتب', root: { letters: 'ك ت ب' } }] })),
  useRoot: jest.fn(() => ({ data: { forms: [] }, isLoading: false })),
}));

jest.mock('../../../api/vocab', () => ({
  createReviewRequestId: jest.fn(() => 'review-request-uuid'),
  useReviewWord: jest.fn(),
  useStartWord: jest.fn(() => ({
    reset: jest.fn(),
    mutate: jest.fn(),
    isPending: false,
    isSuccess: false,
    error: null,
  })),
  useVocabDue: jest.fn(() => ({
    data: {
      due: [
        {
          itemType: 'word',
          key: 'كتب',
          lemma: 'كتب',
          gloss: 'write',
          example: '2:1:1',
          dueOn: '2026-11-17',
          stability: 2,
          difficulty: 5,
        },
      ],
    },
    isLoading: false,
    error: null,
    refetch: jest.fn(),
  })),
  useWordPath: jest.fn(() => ({
    data: {
      pages: [
        { items: [], stages: [{ count: 50, coverage: 0, unlocked: true, completed: false }], stageTotal: 50 },
      ],
    },
    isLoading: false,
    error: null,
    hasNextPage: false,
    isFetchingNextPage: false,
    refetch: jest.fn(),
    fetchNextPage: jest.fn(),
  })),
}));

const reviewMutation = useReviewWord as jest.Mock;
const pathHook = useWordPath as jest.Mock;
const dueHook = useVocabDue as jest.Mock;
const rootsHook = useAyahRoots as jest.Mock;
const rootHook = useRoot as jest.Mock;
const versesHook = useVerses as jest.Mock;
const learnerHook = useActiveLearnerId as jest.Mock;
const requestId = createReviewRequestId as jest.Mock;
const startHook = useStartWord as jest.Mock;

describe('useWordPathSession review saves', () => {
  it('keeps the current due card and retries with the same id after a failed save', async () => {
    const mutateAsync = jest
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ itemType: 'word', key: 'كتب' });
    reviewMutation.mockReturnValue({ mutateAsync, isPending: false });

    const { result } = await renderHook(() => useWordPathSession());
    expect(result.current.currentDue?.lemma).toBe('كتب');
    await act(async () => result.current.reveal());

    await act(async () => {
      await result.current.rate('good');
    });

    expect(result.current.currentDue?.lemma).toBe('كتب');
    expect(result.current.saveError?.message).toBe('offline');
    expect(mutateAsync).toHaveBeenCalledTimes(1);
    expect(mutateAsync).toHaveBeenNthCalledWith(1, {
      lemma: 'كتب',
      rating: 'good',
      requestId: 'review-request-uuid',
    });

    await act(async () => {
      await result.current.retryRate();
    });
    await waitFor(() => expect(result.current.currentDue).toBeNull());
    expect(result.current.currentDue).toBeNull();
    expect(result.current.saveError).toBeNull();
    expect(mutateAsync).toHaveBeenCalledTimes(2);
    expect(mutateAsync).toHaveBeenNthCalledWith(2, {
      lemma: 'كتب',
      rating: 'good',
      requestId: 'review-request-uuid',
    });
    expect(requestId).toHaveBeenCalledTimes(1);
  });
});

afterEach(() => {
  reviewMutation.mockReset();
  pathHook.mockClear();
  dueHook.mockClear();
  rootsHook.mockClear();
  rootHook.mockClear();
  versesHook.mockClear();
  learnerHook.mockClear();
  requestId.mockClear();
  startHook.mockClear();
});
