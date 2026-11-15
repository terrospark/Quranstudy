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
  useWordExplanation,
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
  it('useWordExplanation reads the stored note', async () => {
    apiMock.mockResolvedValue({ explanation: NOTE });
    const { result } = await renderHook(() => useWordExplanation('1:2:1'), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual(NOTE));
    expect(apiMock).toHaveBeenCalledWith('/v1/words/1:2:1/explanation', expect.anything());
  });

  it('useWordExplanation gives null when there is no note yet', async () => {
    apiMock.mockResolvedValue({ explanation: null });
    const { result } = await renderHook(() => useWordExplanation('1:2:1'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it('useWordExplanation is idle without a location or when disabled', async () => {
    const a = await renderHook(() => useWordExplanation(''), { wrapper });
    const b = await renderHook(() => useWordExplanation('1:2:1', false), { wrapper });
    expect(a.result.current.fetchStatus).toBe('idle');
    expect(b.result.current.fetchStatus).toBe('idle');
    expect(apiMock).not.toHaveBeenCalled();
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
