import type { ReactNode } from 'react';
import { IsRestoringProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import { RESTORE_WAIT_MAX_MS, useRestoreSettled } from '../useRestoreSettled';

const restoring = (value: boolean) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <IsRestoringProvider value={value}>{children}</IsRestoringProvider>;
  };

afterEach(() => jest.useRealTimers());

it('holds the screens while the saved answers are read back', async () => {
  const { result } = await renderHook(() => useRestoreSettled(), { wrapper: restoring(true) });
  expect(result.current).toBe(false);
});

it('lets them through once the answers are read', async () => {
  const { result } = await renderHook(() => useRestoreSettled(), { wrapper: restoring(false) });
  expect(result.current).toBe(true);
});

it('never holds the app on a read that hangs', async () => {
  jest.useFakeTimers();
  const { result } = await renderHook(() => useRestoreSettled(), { wrapper: restoring(true) });
  expect(result.current).toBe(false);
  await act(async () => {
    jest.advanceTimersByTime(RESTORE_WAIT_MAX_MS);
  });
  expect(result.current).toBe(true);
});
