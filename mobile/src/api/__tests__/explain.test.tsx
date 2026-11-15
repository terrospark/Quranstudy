import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { waitFor } from '../../test-utils/waitFor';
import { api } from '../client';
import { ApiError } from '../errors';
import {
  explainErrorKind,
  isExplainHidden,
  parseExplanation,
  useExplainWord,
  useReportExplanation,
  useExplainedNote,
  useIsExplaining,
} from '../explain';

jest.mock('../client', () => ({ api: jest.fn() }));
jest.mock('../supabase', () => ({}));

const apiMock = api as jest.Mock;
const NOTE = { text: 'A note about the word.', model: 'some/model' };

let qc: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={qc}>{children}</QueryClientProvider>
);
beforeEach(() => {
  jest.resetAllMocks();
  qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } },
  });
});
afterEach(() => qc.clear());

describe('parseExplanation', () => {
  it('reads a note, and gives null for none or bad input', () => {
    expect(parseExplanation({ explanation: NOTE })).toEqual(NOTE);
    expect(parseExplanation({ explanation: { text: 'x' } })).toEqual({ text: 'x', model: '' });
    expect(parseExplanation({ explanation: null })).toBeNull();
    expect(parseExplanation({ explanation: { text: '' } })).toBeNull();
    expect(parseExplanation({ explanation: { text: 5 } })).toBeNull();
    expect(parseExplanation('junk')).toBeNull();
    expect(parseExplanation(undefined)).toBeNull();
  });
});

describe('error rules', () => {
  it('hides the feature when the server is not configured or the word has no lemma', () => {
    expect(isExplainHidden(new ApiError(503, 'explain_not_configured'))).toBe(true);
    expect(isExplainHidden(new ApiError(404, 'not_explainable'))).toBe(true);
    expect(isExplainHidden(new ApiError(404, 'not_found'))).toBe(true);
    expect(isExplainHidden(new ApiError(502, 'explain_failed'))).toBe(false);
    expect(isExplainHidden(new ApiError(0, 'offline'))).toBe(false);
    expect(isExplainHidden(new Error('x'))).toBe(false);
    expect(isExplainHidden(null)).toBe(false);
  });

  it('names the daily limit, a failed note and being offline', () => {
    expect(explainErrorKind(new ApiError(429, 'explain_limit'))).toBe('limit');
    expect(explainErrorKind(new ApiError(502, 'explain_failed'))).toBe('failed');
    expect(explainErrorKind(new ApiError(0, 'offline'))).toBe('offline');
    expect(explainErrorKind(new ApiError(500))).toBe('failed');
    expect(explainErrorKind(new Error('x'))).toBe('failed');
  });
});

describe('hooks', () => {
  it('useExplainedNote only reads what an explain request stored, never the network', async () => {
    const { result } = await renderHook(() => useExplainedNote('1:2:1'), { wrapper });
    expect(result.current).toBeNull();
    await act(async () => {
      qc.setQueryData(['words', 'explanation', '1:2:1'], NOTE);
    });
    await waitFor(() => expect(result.current).toEqual(NOTE));
    expect(apiMock).not.toHaveBeenCalled();
  });

  it('useIsExplaining counts the explain request in flight for that word only', async () => {
    let finish: (v: unknown) => void = () => undefined;
    apiMock.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const explain = await renderHook(() => useExplainWord('1:2:1'), { wrapper });
    const here = await renderHook(() => useIsExplaining('1:2:1'), { wrapper });
    const other = await renderHook(() => useIsExplaining('1:2:2'), { wrapper });
    expect(here.result.current).toBe(false);
    await act(async () => {
      explain.result.current.mutate();
    });
    await waitFor(() => expect(here.result.current).toBe(true));
    expect(other.result.current).toBe(false);
    await act(async () => finish({ explanation: NOTE }));
    await waitFor(() => expect(here.result.current).toBe(false));
  });

  it('keeps the note when the sheet closed before the answer came', async () => {
    let finish: (v: unknown) => void = () => undefined;
    apiMock.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const explain = await renderHook(() => useExplainWord('1:2:1'), { wrapper });
    await act(async () => {
      explain.result.current.mutate();
    });
    await explain.unmount();
    await act(async () => finish({ explanation: NOTE }));
    await waitFor(() => expect(qc.getQueryData(['words', 'explanation', '1:2:1'])).toEqual(NOTE));
  });

  it('useExplainWord posts with a 30 s timeout and stores the note for the word', async () => {
    apiMock.mockResolvedValue({ explanation: NOTE });
    const { result } = await renderHook(() => useExplainWord('1:2:1'), { wrapper });
    await act(async () => {
      await result.current.mutateAsync();
    });
    expect(apiMock).toHaveBeenCalledWith('/v1/words/1:2:1/explanation', {
      method: 'POST',
      timeoutMs: 30_000,
    });
    expect(qc.getQueryData(['words', 'explanation', '1:2:1'])).toEqual(NOTE);
  });

  it('useExplainWord passes on the server error', async () => {
    apiMock.mockRejectedValue(new ApiError(429, 'explain_limit'));
    const { result } = await renderHook(() => useExplainWord('1:2:1'), { wrapper });
    await act(async () => {
      await result.current.mutateAsync().catch(() => undefined);
    });
    await waitFor(() => expect(result.current.error).toMatchObject({ status: 429 }));
    expect(qc.getQueryData(['words', 'explanation', '1:2:1'])).toBeUndefined();
  });

  it('useReportExplanation posts the report', async () => {
    apiMock.mockResolvedValue(undefined);
    const { result } = await renderHook(() => useReportExplanation('1:2:1'), { wrapper });
    await act(async () => {
      await result.current.mutateAsync();
    });
    expect(apiMock).toHaveBeenCalledWith('/v1/words/1:2:1/explanation/report', { method: 'POST' });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
  });
});
