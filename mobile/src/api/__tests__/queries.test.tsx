import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { haptics } from '../../haptics';
import { useCelebration, useLearner } from '../../state/learner';
import { api, ApiError } from '../client';
import { useFamilyWeek } from '../family';
import { unlockForToday } from '../../features/quranLock/sync';
import { clearSelfLockDone, markSelfLockDone } from '../../features/quranLock/self/bridge';
import { clearChildLockDone, markChildLockDone } from '../../features/quranLock/child/bridge';
import { dateInTimeZone } from '../dates';
import { doneDate, localDate, useActiveLearnerId, useDailyPortion, useMarkAdhkar, useMarkDone, useReciters } from '../queries';
import type { DailyPortionState } from '../types';

jest.mock('../client', () => {
  class ApiError extends Error {
    status: number;
    code?: string;
    constructor(status: number, code?: string, message?: string) {
      super(message);
      this.status = status;
      this.code = code;
    }
  }
  return { api: jest.fn(), ApiError };
});
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../haptics', () => ({ haptics: { warn: jest.fn() } }));
jest.mock('../supabase', () => ({}));
jest.mock('../../features/quranLock/sync', () => ({ unlockForToday: jest.fn() }));
jest.mock('../../features/quranLock/self/bridge', () => ({
  markSelfLockDone: jest.fn(async () => undefined),
  clearSelfLockDone: jest.fn(async () => undefined),
}));
jest.mock('../../features/quranLock/child/bridge', () => ({
  markChildLockDone: jest.fn(async () => undefined),
  clearChildLockDone: jest.fn(async () => undefined),
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));

const apiMock = api as jest.Mock;

// RTL's waitFor deadlocks with react-query here, so poll inside act instead.
async function waitFor(check: () => void, tries = 50): Promise<void> {
  for (let i = 0; ; i++) {
    try {
      check();
      return;
    } catch (e) {
      if (i >= tries) throw e;
      await act(async () => {
        await new Promise<void>((r) => setTimeout(r, 10));
      });
    }
  }
}

let qc: QueryClient;
afterEach(() => qc.clear());

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={qc}>{children}</QueryClientProvider>
);

beforeEach(() => {
  jest.resetAllMocks();
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  useLearner.setState({ learnerId: null });
  useCelebration.setState({ shown: {} });
});

const meJson = {
  learners: [
    { id: 'kid', kind: 'child', nickname: 'Sara' },
    { id: 'adult', kind: 'self', nickname: 'Omar' },
  ],
};

describe('useActiveLearnerId', () => {
  it('is null while /v1/me loads', async () => {
    apiMock.mockReturnValue(new Promise(() => {}));
    const { result } = await renderHook(() => useActiveLearnerId(), { wrapper });
    expect(result.current).toBeNull();
  });

  it('returns the stored id when it is in /v1/me', async () => {
    apiMock.mockResolvedValue(meJson);
    useLearner.setState({ learnerId: 'kid' });
    const { result } = await renderHook(() => useActiveLearnerId(), { wrapper });
    await waitFor(() => expect(result.current).toBe('kid'));
  });

  it('falls back to the default adult when the stored id is gone', async () => {
    apiMock.mockResolvedValue(meJson);
    useLearner.setState({ learnerId: 'deleted' });
    const { result } = await renderHook(() => useActiveLearnerId(), { wrapper });
    await waitFor(() => expect(result.current).toBe('adult'));
  });
});

describe('useReciters', () => {
  it('keeps only the popular reciters from every source', async () => {
    apiMock.mockImplementation(async (path: string) => {
      if (path === '/v1/content/reciters?language=en') {
        return { recitations: [{ id: 7, reciter_name: 'Mishari Rashid al-Afasy', style: null }, { id: 3, reciter_name: 'Abdur-Rahman as-Sudais', style: null }] };
      }
      if (path === '/v1/content/chapter-reciters?language=en') {
        return {
          reciters: [
            { id: 174, name: 'Yasser ad-Dussary', style: { name: 'Murattal' } },
            { id: 160, name: 'Bandar Baleela', style: { name: 'Murattal' } },
            { id: 168, name: 'Muhammad Siddiq al-Minshawi', style: { name: 'with kids' } },
            { id: 173, name: 'Mishari Rashid al-Afasy', style: { name: 'Streaming' } },
            { id: 1, name: 'Already available as ayah audio', style: { name: 'Murattal' } },
          ],
        };
      }
      if (path === '/v1/content/alquran-cloud/reciters') {
        return {
          reciters: [
            { id: 'ar.muhammadjibreel', name: 'Muhammad Jibreel' },
            { id: 'ar.mahermuaiqly', name: 'Maher Al Muaiqly' },
          ],
        };
      }
      if (path === '/v1/content/mp3quran/reciters') {
        return { reciters: [{ id: 81, name: 'Fares Abbad', arabic_name: 'فارس عباد', style: 'Murattal' }, { id: 30, name: 'Saad Al Ghamdi', arabic_name: 'سعد الغامدي', style: 'Murattal' }, { id: 999, name: 'Little-known reciter', style: null }] };
      }
      throw new Error(`Unexpected API request: ${path}`);
    });

    const { result } = await renderHook(() => useReciters(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data?.map(({ id, kind, source }) => [id, kind, source])).toEqual([
      [7, 'ayah', 'qf'],
      [160, 'chapter', 'qf'],
      [172, 'chapter', 'qf'],
      [155, 'chapter', 'qf'],
      ['ar.muhammadjibreel', 'ayah', 'alquranCloud'],
      [81, 'chapter', 'mp3quran'],
    ]);
    expect(qc.getQueryData(['reciters', 'catalog-v8'])).toEqual(result.current.data);
  });

  it('keeps the other catalogs when mp3quran.net is unavailable', async () => {
    apiMock.mockImplementation(async (path: string) => {
      if (path === '/v1/content/reciters?language=en') {
        return { recitations: [{ id: 7, reciter_name: 'Mishari Rashid al-Afasy', style: null }, { id: 3, reciter_name: 'Abdur-Rahman as-Sudais', style: null }] };
      }
      if (path === '/v1/content/mp3quran/reciters') throw new Error('mp3quran down');
      return { reciters: [] };
    });
    const { result } = await renderHook(() => useReciters(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.map(({ id }) => id)).toEqual([7, 172, 155]);
  });

  it('keeps the ayah catalog available when chapter-reciter metadata fails', async () => {
    apiMock.mockImplementation(async (path: string) => {
      if (path === '/v1/content/reciters?language=en') {
        return { recitations: [{ id: 7, reciter_name: 'Mishari Rashid al-Afasy', style: null }, { id: 3, reciter_name: 'Abdur-Rahman as-Sudais', style: null }] };
      }
      throw new Error(`Unavailable: ${path}`);
    });

    const { result } = await renderHook(() => useReciters(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    // Hady Toure is added by id, so he stays offered even without the chapter-reciter list.
    expect(result.current.data?.map(({ id, kind, source }) => [id, kind, source])).toEqual([
      [7, 'ayah', 'qf'],
      [172, 'chapter', 'qf'],
      [155, 'chapter', 'qf'],
    ]);
  });
});

function dailyPortion(remaining: number, done: string[], completed = false): DailyPortionState {
  return {
    settings: null,
    today: { date: '', amountDone: 0, completed, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false },
    streak: { current: 0, longest: 0, graceAvailable: true, graceUsedOn: null },
    portion: { from: '1:1', to: '1:2', keys: ['1:1', '1:2'], total: 2, done, remaining },
    memorize: null,
    portionError: null,
  };
}
const dailyPortionJson = (remaining: number, done: string[], completed = remaining === 0) => ({
  today: { date: localDate(), amount_done: done.length, completed },
  portion: { from: '1:1', to: '1:2', keys: ['1:1', '1:2'], total: 2, done, remaining },
});

describe('done date time zone', () => {
  // 2026-11-23 23:30 UTC: already the 24th in Lagos (UTC+1), still the 23rd in Honolulu (UTC-10).
  const instant = new Date('2026-11-23T23:30:00Z');

  it('formats the date in the given zone and falls back for a bad or missing zone', () => {
    expect(dateInTimeZone('Africa/Lagos', instant)).toBe('2026-11-24');
    expect(dateInTimeZone('Pacific/Honolulu', instant)).toBe('2026-11-23');
    expect(dateInTimeZone('Not/AZone', instant)).toBe(localDate(instant));
    expect(dateInTimeZone(null, instant)).toBe(localDate(instant));
  });

  it('uses the stored daily-portion zone, not the device zone', () => {
    qc.setQueryData(['daily-portion', 'a'], {
      ...dailyPortion(2, []),
      settings: { unit: 'ayahs', amount: 2, reminderTime: null, ways: 'read', memorizeUnit: null, memorizeAmount: null, memorizeStartPosition: null, timezone: 'Africa/Lagos', includeAdhkar: false },
    });
    qc.setQueryData(['daily-portion', 'b'], {
      ...dailyPortion(2, []),
      settings: { unit: 'ayahs', amount: 2, reminderTime: null, ways: 'read', memorizeUnit: null, memorizeAmount: null, memorizeStartPosition: null, timezone: 'Pacific/Honolulu', includeAdhkar: false },
    });
    expect(doneDate(qc, 'a', instant)).toBe('2026-11-24');
    expect(doneDate(qc, 'b', instant)).toBe('2026-11-23');
  });

  it('falls back to the device date with no cached settings or an invalid zone', () => {
    expect(doneDate(qc, 'none', instant)).toBe(localDate(instant));
    qc.setQueryData(['daily-portion', 'a'], dailyPortion(2, []));
    expect(doneDate(qc, 'a', instant)).toBe(localDate(instant));
    qc.setQueryData(['daily-portion', 'bad'], {
      ...dailyPortion(2, []),
      settings: { unit: 'ayahs', amount: 2, reminderTime: null, ways: 'read', memorizeUnit: null, memorizeAmount: null, memorizeStartPosition: null, timezone: 'Not/AZone', includeAdhkar: false },
    });
    expect(doneDate(qc, 'bad', instant)).toBe(localDate(instant));
  });

  it('asks for today without a client date, so the server uses the stored zone like the done tap', async () => {
    apiMock.mockResolvedValue(dailyPortionJson(2, []));
    const { result } = await renderHook(() => useDailyPortion('a'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiMock.mock.calls[0][0]).toBe('/v1/learners/a/daily-portion');
  });

  it('sends the stored-zone date in the done request body', async () => {
    jest.useFakeTimers({ doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'nextTick', 'queueMicrotask'] });
    jest.setSystemTime(instant);
    try {
      qc.setQueryData(['daily-portion', 'a'], {
        ...dailyPortion(2, []),
        settings: { unit: 'ayahs', amount: 2, reminderTime: null, ways: 'read', memorizeUnit: null, memorizeAmount: null, memorizeStartPosition: null, timezone: 'Africa/Lagos', includeAdhkar: false },
      });
      apiMock.mockResolvedValue(dailyPortionJson(1, ['1:1']));
      const { result } = await renderHook(() => useMarkDone('a'), { wrapper });
      await act(async () => {
        result.current.mutate('1:1');
      });
      await waitFor(() => expect(apiMock).toHaveBeenCalledTimes(1));
      expect(apiMock.mock.calls[0][1].body.date).toBe('2026-11-24');
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('useMarkDone quran lock', () => {
  it('unlocks locally once the last ayah of today is marked', async () => {
    qc.setQueryData(['daily-portion', 'a'], dailyPortion(1, ['1:1']));
    apiMock.mockResolvedValue(dailyPortionJson(0, ['1:1', '1:2']));
    const { result } = await renderHook(() => useMarkDone('a'), { wrapper });
    await act(async () => {
      result.current.mutate('1:2');
    });
    await waitFor(() => expect(unlockForToday).toHaveBeenCalledTimes(1));
    expect((unlockForToday as jest.Mock).mock.calls[0][1]).toBe('a');
    expect(markSelfLockDone).toHaveBeenCalledWith('a');
    expect(markChildLockDone).toHaveBeenCalledWith('a', undefined, { adhkarDone: false });
  });

  it('opens the iPhone self-lock on the finishing tap even offline, before the server answers', async () => {
    qc.setQueryData(['daily-portion', 'a'], dailyPortion(1, ['1:1']));
    apiMock.mockReturnValue(new Promise(() => {}));
    const { result } = await renderHook(() => useMarkDone('a'), { wrapper });
    await act(async () => {
      result.current.mutate('1:2');
    });
    await waitFor(() => expect(markSelfLockDone).toHaveBeenCalledTimes(1));
    expect(markSelfLockDone).toHaveBeenCalledWith('a');
    expect(markChildLockDone).toHaveBeenCalledWith('a', undefined, { adhkarDone: false });
  });

  it('does not unlock while ayahs remain', async () => {
    qc.setQueryData(['daily-portion', 'a'], dailyPortion(2, []));
    apiMock.mockResolvedValue(dailyPortionJson(1, ['1:1']));
    const { result } = await renderHook(() => useMarkDone('a'), { wrapper });
    await act(async () => {
      result.current.mutate('1:1');
    });
    await waitFor(() => expect(apiMock).toHaveBeenCalledTimes(1));
    expect(unlockForToday).not.toHaveBeenCalled();
    expect(markSelfLockDone).not.toHaveBeenCalled();
    expect(markChildLockDone).not.toHaveBeenCalled();
  });

  it('does not break marking done when the unlock throws', async () => {
    qc.setQueryData(['daily-portion', 'a'], dailyPortion(1, ['1:1']));
    (unlockForToday as jest.Mock).mockImplementation(() => {
      throw new Error('native boom');
    });
    apiMock.mockResolvedValue(dailyPortionJson(0, ['1:1', '1:2']));
    const { result } = await renderHook(() => useMarkDone('a'), { wrapper });
    await act(async () => {
      result.current.mutate('1:2');
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
  });
  describe('when the server refuses the finishing tap', () => {
    const finish = async () => {
      qc.setQueryData(['daily-portion', 'a'], dailyPortion(1, ['1:1']));
      const { result } = await renderHook(() => useMarkDone('a'), { wrapper });
      await act(async () => {
        result.current.mutate('1:2');
      });
      await waitFor(() => expect(result.current.isError || result.current.isSuccess).toBe(true));
      return result;
    };

    it('takes the local done mark back from the iPhone self-lock and child lock', async () => {
      apiMock.mockRejectedValue(new ApiError(409, 'conflict', 'no'));
      await finish();
      await waitFor(() => expect(clearSelfLockDone).toHaveBeenCalledWith('a'));
      expect(clearChildLockDone).toHaveBeenCalledWith('a');
      expect(qc.getQueryData<DailyPortionState>(['daily-portion', 'a'])?.today.completed).toBe(false);
    });

    it('keeps the mark when the failure is the network, not a refusal', async () => {
      apiMock.mockRejectedValue(new ApiError(0, 'network', 'down'));
      await finish();
      expect(clearSelfLockDone).not.toHaveBeenCalled();
      expect(clearChildLockDone).not.toHaveBeenCalled();
    });

    it.each([408, 429, 500, 503])('keeps the mark for a %i, which does not say the done was refused', async (status) => {
      apiMock.mockRejectedValue(new ApiError(status, 'x', 'no'));
      await finish();
      expect(clearSelfLockDone).not.toHaveBeenCalled();
      expect(clearChildLockDone).not.toHaveBeenCalled();
    });

    it('keeps the mark for a write queued while offline (it is not an error)', async () => {
      apiMock.mockRejectedValue(new ApiError(0, 'offline', 'offline'));
      await finish();
      expect(clearSelfLockDone).not.toHaveBeenCalled();
      expect(clearChildLockDone).not.toHaveBeenCalled();
    });

    it('does nothing when this tap did not open the locks', async () => {
      qc.setQueryData(['daily-portion', 'a'], dailyPortion(2, []));
      apiMock.mockRejectedValue(new ApiError(409, 'conflict', 'no'));
      const { result } = await renderHook(() => useMarkDone('a'), { wrapper });
      await act(async () => {
        result.current.mutate('1:1');
      });
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(clearSelfLockDone).not.toHaveBeenCalled();
      expect(clearChildLockDone).not.toHaveBeenCalled();
    });

    it('keeps the mark when earlier chunks were already saved (a partial failure)', async () => {
      const keys = Array.from({ length: 301 }, (_, i) => `2:${i + 1}`);
      const big = dailyPortion(301, []);
      qc.setQueryData(['daily-portion', 'a'], { ...big, portion: { ...big.portion!, keys, total: 301 } });
      apiMock.mockResolvedValueOnce(dailyPortionJson(1, keys.slice(0, 300))).mockRejectedValueOnce(new ApiError(409, 'conflict', 'no'));
      const { result } = await renderHook(() => useMarkDone('a'), { wrapper });
      await act(async () => {
        result.current.mutate({ verseKeys: keys });
      });
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(clearSelfLockDone).not.toHaveBeenCalled();
      expect(clearChildLockDone).not.toHaveBeenCalled();
    });
  });
});

describe('the child lock when the Parent asks for the adhkar too', () => {
  const withAdhkar = (completed: boolean, slot?: 'adhkarMorning' | 'adhkarEvening'): DailyPortionState => {
    const base = dailyPortion(completed ? 0 : 1, completed ? ['1:1', '1:2'] : ['1:1'], completed);
    const today = { ...base.today, date: localDate() };
    return { ...base, today: slot ? { ...today, [slot]: true } : today };
  };

  it('finishing the portion with no adhkar yet passes adhkarDone false to the child lock', async () => {
    qc.setQueryData(['daily-portion', 'a'], withAdhkar(false));
    apiMock.mockReturnValue(new Promise(() => {}));
    const { result } = await renderHook(() => useMarkDone('a'), { wrapper });
    await act(async () => {
      result.current.mutate('1:2');
    });
    await waitFor(() => expect(markChildLockDone).toHaveBeenCalledTimes(1));
    expect(markChildLockDone).toHaveBeenCalledWith('a', undefined, { adhkarDone: false });
  });

  it.each(['adhkarMorning', 'adhkarEvening'] as const)('finishing the portion after %s passes adhkarDone true', async (slot) => {
    qc.setQueryData(['daily-portion', 'a'], withAdhkar(false, slot));
    apiMock.mockReturnValue(new Promise(() => {}));
    const { result } = await renderHook(() => useMarkDone('a'), { wrapper });
    await act(async () => {
      result.current.mutate('1:2');
    });
    await waitFor(() => expect(markChildLockDone).toHaveBeenCalledTimes(1));
    expect(markChildLockDone).toHaveBeenCalledWith('a', undefined, { adhkarDone: true });
  });

  it('a cache from before the adhkar fields counts as no adhkar done', async () => {
    const old = dailyPortion(1, ['1:1']);
    const { adhkarMorning: _m, adhkarEvening: _e, ...today } = old.today;
    qc.setQueryData(['daily-portion', 'a'], { ...old, today });
    apiMock.mockReturnValue(new Promise(() => {}));
    const { result } = await renderHook(() => useMarkDone('a'), { wrapper });
    await act(async () => {
      result.current.mutate('1:2');
    });
    await waitFor(() => expect(markChildLockDone).toHaveBeenCalledTimes(1));
    expect(markChildLockDone).toHaveBeenCalledWith('a', undefined, { adhkarDone: false });
  });

  it('ticking the adhkar after the portion is done tells the child lock, once, before the server answers', async () => {
    qc.setQueryData(['daily-portion', 'a'], withAdhkar(true));
    apiMock.mockReturnValue(new Promise(() => {}));
    const { result } = await renderHook(() => useMarkAdhkar('a'), { wrapper });
    await act(async () => {
      result.current.mutate('morning');
    });
    await waitFor(() => expect(markChildLockDone).toHaveBeenCalledTimes(1));
    expect(markChildLockDone).toHaveBeenCalledWith('a', undefined, { adhkarDone: true });
    // The adhkar requirement belongs to the child lock only.
    expect(markSelfLockDone).not.toHaveBeenCalled();
    expect(unlockForToday).not.toHaveBeenCalled();
  });

  it("a cached yesterday that was completed does not count: ticking the adhkar does not open the shield", async () => {
    const yesterday = withAdhkar(true);
    qc.setQueryData(['daily-portion', 'a'], { ...yesterday, today: { ...yesterday.today, date: '2000-01-01' } });
    apiMock.mockReturnValue(new Promise(() => {}));
    const { result } = await renderHook(() => useMarkAdhkar('a'), { wrapper });
    await act(async () => {
      result.current.mutate('morning');
    });
    await waitFor(() => expect(qc.getQueryData<DailyPortionState>(['daily-portion', 'a'])?.today.adhkarMorning).toBe(true));
    expect(markChildLockDone).not.toHaveBeenCalled();
  });

  it('ticking the adhkar before the portion is done does not touch the child lock', async () => {
    qc.setQueryData(['daily-portion', 'a'], withAdhkar(false));
    apiMock.mockReturnValue(new Promise(() => {}));
    const { result } = await renderHook(() => useMarkAdhkar('a'), { wrapper });
    await act(async () => {
      result.current.mutate('evening');
    });
    await waitFor(() => expect(qc.getQueryData<DailyPortionState>(['daily-portion', 'a'])?.today.adhkarEvening).toBe(true));
    expect(markChildLockDone).not.toHaveBeenCalled();
  });

  it('the server taking the tick back (an error) does not tell the child lock', async () => {
    qc.setQueryData(['daily-portion', 'a'], withAdhkar(false));
    apiMock.mockRejectedValue(new ApiError(409, 'conflict', 'no'));
    const { result } = await renderHook(() => useMarkAdhkar('a'), { wrapper });
    await act(async () => {
      result.current.mutate('morning');
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(markChildLockDone).not.toHaveBeenCalled();
  });

  describe('when the server refuses the adhkar tick that opened the phone', () => {
    const tick = async () => {
      qc.setQueryData(['daily-portion', 'a'], withAdhkar(true));
      const { result } = await renderHook(() => useMarkAdhkar('a'), { wrapper });
      await act(async () => {
        result.current.mutate('morning');
      });
      await waitFor(() => expect(result.current.isError || result.current.isSuccess).toBe(true));
    };

    it('takes the child lock done mark back, as a refused portion tap does', async () => {
      apiMock.mockRejectedValue(new ApiError(409, 'conflict', 'no'));
      await tick();
      await waitFor(() => expect(clearChildLockDone).toHaveBeenCalledWith('a'));
      expect(qc.getQueryData<DailyPortionState>(['daily-portion', 'a'])?.today.adhkarMorning).toBe(false);
    });

    it.each([0, 408, 429, 500])('keeps the mark for a %i, which does not say the tick was refused', async (status) => {
      apiMock.mockRejectedValue(new ApiError(status, 'x', 'no'));
      await tick();
      expect(clearChildLockDone).not.toHaveBeenCalled();
    });

    it('does nothing when this tick did not open the phone', async () => {
      qc.setQueryData(['daily-portion', 'a'], withAdhkar(false));
      apiMock.mockRejectedValue(new ApiError(409, 'conflict', 'no'));
      const { result } = await renderHook(() => useMarkAdhkar('a'), { wrapper });
      await act(async () => {
        result.current.mutate('morning');
      });
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(clearChildLockDone).not.toHaveBeenCalled();
    });
  });
});

describe('useMarkDone', () => {
  it('sends one read ayah exactly as before', async () => {
    qc.setQueryData(['daily-portion', 'a'], dailyPortion(2, []));
    apiMock.mockResolvedValue(dailyPortionJson(1, ['1:1']));
    const { result } = await renderHook(() => useMarkDone('a'), { wrapper });
    await act(async () => {
      result.current.mutate('1:1');
    });
    await waitFor(() => expect(apiMock).toHaveBeenCalledTimes(1));
    const body = apiMock.mock.calls[0][1].body;
    expect(Object.keys(body).sort()).toEqual(['date', 'request_id', 'verse_key']);
    expect(body.verse_key).toBe('1:1');
  });

  it('ticks many read ayat in one request and completes the day by read', async () => {
    qc.setQueryData(['daily-portion', 'a'], dailyPortion(2, []));
    apiMock.mockResolvedValue(dailyPortionJson(0, ['1:1', '1:2']));
    const { result } = await renderHook(() => useMarkDone('a'), { wrapper });
    await act(async () => {
      result.current.mutate({ verseKeys: ['1:1', '1:2'] });
    });
    await waitFor(() => expect(apiMock).toHaveBeenCalledTimes(1));
    const body = apiMock.mock.calls[0][1].body;
    expect(body).toMatchObject({ verse_keys: ['1:1', '1:2'], way: 'read' });
    expect(body.verse_key).toBeUndefined();
    expect(unlockForToday).toHaveBeenCalledTimes(1);
  });

  it('ticks memorize ayat on the memorize slice and unlocks once when it finishes the day', async () => {
    const start = {
      ...dailyPortion(2, []),
      memorize: { from: '3:1', to: '3:2', keys: ['3:1', '3:2'], total: 2, done: [], remaining: 2 },
    };
    qc.setQueryData(['daily-portion', 'a'], start);
    let resolve: (v: unknown) => void = () => {};
    apiMock.mockReturnValue(new Promise((r) => (resolve = r)));
    const { result } = await renderHook(() => useMarkDone('a'), { wrapper });
    await act(async () => {
      result.current.mutate({ verseKeys: ['3:1', '3:2'], way: 'memorize' });
    });
    await waitFor(() => {
      const got = qc.getQueryData<DailyPortionState>(['daily-portion', 'a']);
      expect(got?.memorize).toMatchObject({ done: ['3:1', '3:2'], remaining: 0 });
      expect(got?.portion).toMatchObject({ done: [], remaining: 2 });
      expect(got?.today).toMatchObject({ completed: true, completedBy: 'memorize', memorizeDone: 2, adhkarMorning: false, adhkarEvening: false });
    });
    expect(apiMock.mock.calls[0][1].body).toMatchObject({ verse_keys: ['3:1', '3:2'], way: 'memorize' });
    // Memorizing finishes the day too, so both iPhone locks open on that tap.
    expect(markSelfLockDone).toHaveBeenCalledWith('a');
    expect(markChildLockDone).toHaveBeenCalledWith('a', undefined, { adhkarDone: false });
    expect(unlockForToday).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolve({ ...dailyPortionJson(2, []), today: { date: localDate(), amount_done: 0, completed: true, completed_by: 'memorize', memorize_done: 2 } });
    });
  });

  it('splits more than 300 keys into several requests', async () => {
    const keys = Array.from({ length: 650 }, (_, i) => `2:${i + 1}`);
    apiMock.mockResolvedValue(dailyPortionJson(2, []));
    const { result } = await renderHook(() => useMarkDone('a'), { wrapper });
    await act(async () => {
      result.current.mutate({ verseKeys: keys });
    });
    await waitFor(() => expect(apiMock).toHaveBeenCalledTimes(3));
    expect(apiMock.mock.calls.map((c) => c[1].body.verse_keys.length)).toEqual([300, 300, 50]);
    const ids = apiMock.mock.calls.map((c) => c[1].body.request_id);
    expect(new Set(ids).size).toBe(3);
  });

  it('updates optimistically, then rolls back and warns on error', async () => {
    qc.setQueryData(['daily-portion', 'a'], dailyPortion(2, []));
    let reject: (e: Error) => void = () => {};
    apiMock.mockReturnValue(new Promise((_, r) => (reject = r)));
    const { result } = await renderHook(() => useMarkDone('a'), { wrapper });

    await act(async () => {
      result.current.mutate('1:1');
    });
    await waitFor(() =>
      expect(qc.getQueryData<DailyPortionState>(['daily-portion', 'a'])?.portion).toMatchObject({ done: ['1:1'], remaining: 1 }),
    );
    await act(async () => {
      reject(new Error('boom'));
    });
    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(qc.getQueryData<DailyPortionState>(['daily-portion', 'a'])?.portion).toMatchObject({ done: [], remaining: 2 });
    expect(haptics.warn).toHaveBeenCalledTimes(1);
    expect(router.push).not.toHaveBeenCalled();
    expect(useCelebration.getState().shown).toEqual({});
  });

  it('a later chunk failing refetches the Daily Portion instead of undoing the chunks already saved', async () => {
    const keys = Array.from({ length: 650 }, (_, i) => `2:${i + 1}`);
    qc.setQueryData(['daily-portion', 'a'], dailyPortion(2, []));
    apiMock.mockResolvedValueOnce(dailyPortionJson(2, [])).mockRejectedValueOnce(new Error('boom'));
    const invalidate = jest.spyOn(qc, 'invalidateQueries');
    const { result } = await renderHook(() => useMarkDone('a'), { wrapper });
    await act(async () => {
      result.current.mutate({ verseKeys: keys });
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['daily-portion', 'a'] });
  });

  it('a single request failing still rolls back without a refetch', async () => {
    qc.setQueryData(['daily-portion', 'a'], dailyPortion(2, []));
    apiMock.mockRejectedValueOnce(new Error('boom'));
    const invalidate = jest.spyOn(qc, 'invalidateQueries');
    const { result } = await renderHook(() => useMarkDone('a'), { wrapper });
    await act(async () => {
      result.current.mutate({ verseKeys: ['1:1'] });
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['daily-portion', 'a'] });
  });

  it('opens /done once when the goal is crossed', async () => {
    qc.setQueryData(['daily-portion', 'a'], dailyPortion(1, ['1:1']));
    apiMock.mockResolvedValue(dailyPortionJson(0, ['1:1', '1:2']));
    const { result } = await renderHook(() => useMarkDone('a'), { wrapper });
    await act(async () => {
      result.current.mutate('1:2');
    });
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/done'));
    expect(apiMock.mock.calls[0][0]).toBe('/v1/learners/a/daily-portion/done');
    expect(useCelebration.getState().shown).toEqual({ a: localDate() });
    // A second mark-done after the goal was already met does not reopen it.
    await act(async () => {
      result.current.mutate('1:2');
    });
    await waitFor(() => expect(apiMock).toHaveBeenCalledTimes(2));
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  it('does not open /done when the day was already shown for this learner', async () => {
    useCelebration.setState({ shown: { a: localDate() } });
    qc.setQueryData(['daily-portion', 'a'], dailyPortion(1, ['1:1']));
    apiMock.mockResolvedValue(dailyPortionJson(0, ['1:1', '1:2']));
    const { result } = await renderHook(() => useMarkDone('a'), { wrapper });
    await act(async () => {
      result.current.mutate('1:2');
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(router.push).not.toHaveBeenCalled();
  });

  it('does not reopen after a restart the same day, does the next day', async () => {
    const store = jest.requireMock('@react-native-async-storage/async-storage') as { getItem: jest.Mock };
    store.getItem.mockResolvedValue(JSON.stringify({ state: { shown: { a: localDate() } }, version: 0 }));
    await act(async () => {
      await useCelebration.persist.rehydrate();
    });
    expect(useCelebration.getState().shouldShow('a', localDate())).toBe(false);
    expect(useCelebration.getState().shouldShow('a', '2099-01-01')).toBe(true);
    store.getItem.mockResolvedValue(JSON.stringify({ state: { shown: { a: '2000-01-01' } }, version: 0 }));
    await act(async () => {
      await useCelebration.persist.rehydrate();
    });
    expect(useCelebration.getState().shouldShow('a', localDate())).toBe(true);
  });

  it('two mark-dones in flight at once open /done exactly once', async () => {
    qc.setQueryData(['daily-portion', 'a'], dailyPortion(2, []));
    const resolvers: ((v: unknown) => void)[] = [];
    apiMock.mockImplementation(() => new Promise((r) => resolvers.push(r)));
    const { result } = await renderHook(() => useMarkDone('a'), { wrapper });
    await act(async () => {
      result.current.mutate('1:1');
      result.current.mutate('1:2');
    });
    await waitFor(() => expect(resolvers).toHaveLength(2));
    await act(async () => {
      resolvers[0](dailyPortionJson(0, ['1:1', '1:2']));
      resolvers[1](dailyPortionJson(0, ['1:1', '1:2']));
    });
    await waitFor(() => expect(useCelebration.getState().shown).toEqual({ a: localDate() }));
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith('/done');
  });

  it('a failure after a prior success never pushes', async () => {
    qc.setQueryData(['daily-portion', 'a'], dailyPortion(1, ['1:1']));
    apiMock.mockResolvedValueOnce(dailyPortionJson(0, ['1:1', '1:2']));
    const { result } = await renderHook(() => useMarkDone('a'), { wrapper });
    await act(async () => {
      result.current.mutate('1:2');
    });
    await waitFor(() => expect(router.push).toHaveBeenCalledTimes(1));
    apiMock.mockRejectedValueOnce(new Error('boom'));
    await act(async () => {
      result.current.mutate('1:2');
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  it('a cold cache never counts as "not completed"', async () => {
    apiMock.mockResolvedValue(dailyPortionJson(0, ['1:1', '1:2']));
    const { result } = await renderHook(() => useMarkDone('a'), { wrapper });
    await act(async () => {
      result.current.mutate('1:2');
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(router.push).not.toHaveBeenCalled();
    expect(useCelebration.getState().shown).toEqual({});
  });

  it('does not open /done once the session was cleared (sign-out)', async () => {
    qc.setQueryData(['daily-portion', 'a'], dailyPortion(1, ['1:1']));
    let resolve: (v: unknown) => void = () => {};
    apiMock.mockReturnValue(new Promise((r) => (resolve = r)));
    const { result } = await renderHook(() => useMarkDone('a'), { wrapper });
    await act(async () => {
      result.current.mutate('1:2');
    });
    await waitFor(() => expect(apiMock).toHaveBeenCalled());
    await act(async () => {
      qc.clear();
      resolve(dailyPortionJson(0, ['1:1', '1:2']));
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(router.push).not.toHaveBeenCalled();
  });

  it('opens /done for a goal in pages, which has no portion', async () => {
    qc.setQueryData(['daily-portion', 'a'], { ...dailyPortion(0, []), portion: null });
    apiMock.mockResolvedValue({ today: { date: localDate(), amount_done: 3, completed: true } });
    const { result } = await renderHook(() => useMarkDone('a'), { wrapper });
    await act(async () => {
      result.current.mutate('1:1');
    });
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/done'));
  });

  it('a mark-done invalidates history and the week line updates', async () => {
    qc.setQueryData(['daily-portion', 'a'], dailyPortion(1, ['1:1']));
    let amount = 1;
    apiMock.mockImplementation(async (path: string) =>
      path.includes('/daily-portion/history')
        ? { days: [{ date: localDate(), amount_done: amount, completed: false }] }
        : dailyPortionJson(0, ['1:1', '1:2']),
    );
    const { result } = await renderHook(
      () => ({ week: useFamilyWeek(['a']), mark: useMarkDone('a') }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.week.data).toEqual({ a: 1 }));
    amount = 2;
    await act(async () => {
      result.current.mark.mutate('1:2');
    });
    await waitFor(() => expect(result.current.week.data).toEqual({ a: 2 }));
    const historyCalls = apiMock.mock.calls.filter(([p]) => String(p).includes('/daily-portion/history'));
    expect(historyCalls).toHaveLength(2);
  });

  it('does not celebrate when remaining was already 0', async () => {
    qc.setQueryData(['daily-portion', 'a'], dailyPortion(0, ['1:1', '1:2'], true));
    apiMock.mockResolvedValue(dailyPortionJson(0, ['1:1', '1:2']));
    const { result } = await renderHook(() => useMarkDone('a'), { wrapper });
    await act(async () => {
      result.current.mutate('1:2');
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(router.push).not.toHaveBeenCalled();
  });

  it('does not post without a learner', async () => {
    const { result } = await renderHook(() => useMarkDone(null), { wrapper });
    await act(async () => {
      result.current.mutate('1:1');
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(apiMock).not.toHaveBeenCalled();
    expect(result.current.error).toMatchObject({ code: 'no_learner' });
  });
});
