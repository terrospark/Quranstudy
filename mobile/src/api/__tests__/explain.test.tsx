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
  useExplainPartial,
  useExplainWord,
  useReportExplanation,
  useExplainedNote,
  useIsExplaining,
} from '../explain';
import { streamExplanation } from '../explainStream';

jest.mock('../client', () => ({
  api: jest.fn(),
  ApiError: jest.requireActual('../errors').ApiError,
  OFFLINE_MESSAGE: jest.requireActual('../errors').OFFLINE_MESSAGE,
}));
jest.mock('../supabase', () => ({}));
jest.mock('../explainStream', () => ({
  ...jest.requireActual('../explainStream'),
  streamExplanation: jest.fn(),
}));

const apiMock = api as jest.Mock;
const streamMock = streamExplanation as jest.Mock;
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
afterEach(async () => {
  // The mutation cache notifies its observers on a timer; let it settle inside act.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  qc.clear();
});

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
    streamMock.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const explain = await renderHook(() => useExplainWord('1:2:1'), { wrapper });
    const here = await renderHook(() => useIsExplaining('1:2:1'), { wrapper });
    const other = await renderHook(() => useIsExplaining('1:2:2'), { wrapper });
    expect(here.result.current).toBe(false);
    await act(async () => {
      explain.result.current.mutate();
    });
    await waitFor(() => expect(here.result.current).toBe(true));
    expect(other.result.current).toBe(false);
    await act(async () => finish(NOTE));
    await waitFor(() => expect(here.result.current).toBe(false));
  });

  it('keeps the note when the sheet closed before the answer came', async () => {
    let finish: (v: unknown) => void = () => undefined;
    streamMock.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const explain = await renderHook(() => useExplainWord('1:2:1'), { wrapper });
    await act(async () => {
      explain.result.current.mutate();
    });
    await explain.unmount();
    await act(async () => finish(NOTE));
    await waitFor(() => expect(qc.getQueryData(['words', 'explanation', '1:2:1'])).toEqual(NOTE));
    // The mutation cache notifies its observers on a timer; let it settle inside act.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  });

  it('useExplainWord streams the note and keeps it as the word’s explanation', async () => {
    streamMock.mockImplementation(async (_location, handlers) => {
      handlers.onDelta?.('The root ');
      handlers.onDelta?.('is about praise.');
      return NOTE;
    });
    const { result } = await renderHook(() => useExplainWord('1:2:1'), { wrapper });
    await act(async () => {
      await result.current.mutateAsync();
    });
    expect(streamMock).toHaveBeenCalledWith('1:2:1', expect.any(Object));
    expect(qc.getQueryData(['words', 'explanation', '1:2:1'])).toEqual(NOTE);
  });

  it('shows the text while it is written, and lets go of it after', async () => {
    let finish: (v: unknown) => void = () => undefined;
    streamMock.mockImplementation(async (_location, handlers) => {
      handlers.onDelta?.('The root ');
      return new Promise((resolve) => {
        finish = (v) => resolve(v as typeof NOTE);
      });
    });
    const explain = await renderHook(() => useExplainWord('1:2:1'), { wrapper });
    const partial = await renderHook(() => useExplainPartial('1:2:1'), { wrapper });
    await act(async () => {
      explain.result.current.mutate();
    });
    await waitFor(() => expect(partial.result.current).toBe('The root '));
    await act(async () => finish(NOTE));
    await waitFor(() => expect(partial.result.current).toBe(''));
  });

  it('useExplainWord passes on the server error and drops the partial text', async () => {
    streamMock.mockRejectedValue(new ApiError(429, 'explain_limit'));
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
