import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './errors';

/** Client errors (4xx) will not change on retry; offline and 5xx get two more tries. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  const clientError = error instanceof ApiError && error.status >= 400 && error.status < 500;
  return !clientError && failureCount < 2;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: shouldRetry,
      gcTime: process.env.NODE_ENV === 'test' ? Infinity : 1000 * 60 * 5,
    },
    mutations: {
      gcTime: process.env.NODE_ENV === 'test' ? Infinity : 1000 * 60 * 5,
    },
  },
});
