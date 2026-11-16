import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { useUpdateLearner } from '../../../api/family';
import { validateTarget } from '../TargetForm';

jest.mock('../../../api/client', () => ({
  ...jest.requireActual('../../../api/client'),
  api: jest.fn().mockResolvedValue({}),
}));
jest.mock('../../../api/supabase', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({ router: { back: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn() } }));

const base = { scope: 'juz' as const, juz: 30, fromChapter: null, toChapter: null, pace: null };

describe('validateTarget', () => {
  it('builds the snake_case body the server accepts for a juz', () => {
    expect(validateTarget(base)).toEqual({ ok: true, body: { scope: 'juz', juz: 30 } });
  });

  it('builds a surahs body with a pace, and no juz key', () => {
    expect(validateTarget({ ...base, scope: 'surahs', juz: null, fromChapter: 67, toChapter: 114, pace: 5 })).toEqual({
      ok: true,
      body: { scope: 'surahs', from_chapter: 67, to_chapter: 114, weekly_pace: 5 },
    });
  });

  it.each([0, 31, 1.5, NaN, null])('rejects juz %s', (juz) => {
    expect(validateTarget({ ...base, juz })).toEqual({ ok: false, error: 'Choose a juz from 1 to 30' });
  });

  it('asks for both surahs when either is missing', () => {
    for (const [fromChapter, toChapter] of [[null, 70], [67, null], [null, null]] as const) {
      expect(validateTarget({ ...base, scope: 'surahs', juz: null, fromChapter, toChapter })).toEqual({
        ok: false,
        error: 'Enter both surahs',
      });
    }
  });

  it('rejects a surah outside 1–114', () => {
    expect(validateTarget({ ...base, scope: 'surahs', juz: null, fromChapter: 0, toChapter: 115 })).toEqual({
      ok: false,
      error: 'Choose surahs from 1 to 114',
    });
  });

  it('rejects a first surah after the last', () => {
    expect(validateTarget({ ...base, scope: 'surahs', juz: null, fromChapter: 80, toChapter: 70 })).toEqual({
      ok: false,
      error: 'The first surah must come before the last',
    });
  });

  it.each([0, 51, 2.5])('rejects pace %s', (pace) => {
    expect(validateTarget({ ...base, pace })).toEqual({
      ok: false,
      error: 'Pace must be between 1 and 50 ayat a week',
    });
  });
});

describe('useUpdateLearner', () => {
  it('invalidates the profile list on success', async () => {
    const qc = new QueryClient();
    const spy = jest.spyOn(qc, 'invalidateQueries');
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );
    const { result } = await renderHook(() => useUpdateLearner('l2'), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ goal: 'understand' });
    });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['me'] });
  });
});
