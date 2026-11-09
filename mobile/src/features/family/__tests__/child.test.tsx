import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { useUpdateLearner } from '../../../api/family';
import { HistoryDots } from '../HistoryDots';
import { RemoveChild } from '../RemoveChild';
import { WirdControl } from '../WirdControl';
import { PathStepper } from '../PathStepper';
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

describe('PathStepper', () => {
  it('lets stage labels wrap instead of truncating', async () => {
    await render(<PathStepper name="Yusuf" level="learning_letters" onMove={jest.fn()} />);
    for (const label of ['Starting out', 'Learning letters', 'Reading slowly', 'Reading fluently', 'Memorizing']) {
      const text = screen.getByText(label);
      expect(text.props.numberOfLines).toBeUndefined();
      expect(text.props.ellipsizeMode).toBeUndefined();
    }
  });
});

describe('WirdControl timezone', () => {
  it('saves the device timezone when there are no settings yet', async () => {
    const spy = jest
      .spyOn(Intl, 'DateTimeFormat')
      .mockImplementation(() => ({ resolvedOptions: () => ({ timeZone: 'Asia/Karachi' }) }) as Intl.DateTimeFormat);
    const onSave = jest.fn();
    await render(<WirdControl current={null} onSave={onSave} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Save daily goal' }));
    expect(onSave).toHaveBeenCalledWith({ unit: 'ayahs', amount: 5, reminderTime: null, timezone: 'Asia/Karachi' });
    spy.mockRestore();
  });
});

describe('RemoveChild', () => {
  it('enables Remove when the typed name has a trailing space, but stays case-sensitive', async () => {
    await render(<RemoveChild name="Yusuf" onRemove={jest.fn()} />);
    const input = screen.getByLabelText('Type the nickname to confirm');
    await fireEvent.changeText(input, 'Yusuf ');
    expect(screen.getByRole('button', { name: 'Remove Yusuf' }).props.accessibilityState.disabled).toBe(false);
    await fireEvent.changeText(input, 'yusuf');
    expect(screen.getByRole('button', { name: 'Remove Yusuf' }).props.accessibilityState.disabled).toBe(true);
  });
});

describe('HistoryDots', () => {
  it('draws days oldest first with each status', async () => {
    const days = [
      { date: '2026-11-07', status: 'missed' as const },
      { date: '2026-11-08', status: 'grace' as const },
      { date: '2026-11-09', status: 'done' as const },
    ];
    await render(<HistoryDots days={days} current={1} longest={4} />);
    const dots = screen.getAllByTestId(/^day-/);
    expect(dots.map((d) => d.props.testID)).toEqual(['day-missed', 'day-grace', 'day-done']);
    expect(dots.map((d) => d.props.accessibilityLabel)).toEqual([
      '2026-11-07 missed',
      '2026-11-08 rest day',
      '2026-11-09 done',
    ]);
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
