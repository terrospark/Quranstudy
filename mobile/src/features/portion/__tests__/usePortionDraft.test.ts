import { act, renderHook } from '@testing-library/react-native';
import type { DailyPortionSettings } from '../../../api/types';
import { usePortionDraft } from '../usePortionDraft';

jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), success: jest.fn(), warn: jest.fn() } }));

const current: DailyPortionSettings = {
  unit: 'pages',
  amount: 2,
  ways: 'read',
  memorizeUnit: null,
  memorizeAmount: null,
  memorizeStartPosition: null,
  reminderTime: null,
  timezone: 'Africa/Lagos', includeAdhkar: false,
};

it('sends the way, both amounts and nothing until Save', async () => {
  const save = jest.fn(() => Promise.resolve());
  const onSaved = jest.fn();
  const { result } = await renderHook(() => usePortionDraft(current, save, onSaved));
  await act(async () => result.current.setWays('either'));
  await act(async () => result.current.stepMemorize(1));
  await act(async () => result.current.stepRead(1));
  expect(save).not.toHaveBeenCalled();
  await act(async () => {
    await result.current.submit();
  });
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({ ways: 'either', unit: 'pages', amount: 3, memorizeUnit: 'ayahs', memorizeAmount: 4, timezone: 'Africa/Lagos' }),
  );
  expect(onSaved).toHaveBeenCalled();
});

it('shows the failure and keeps the draft so the Learner can try again', async () => {
  const save = jest.fn(() => Promise.reject(new Error('Could not save')));
  const onSaved = jest.fn();
  const { result } = await renderHook(() => usePortionDraft(current, save, onSaved));
  await act(async () => result.current.setReadUnit('juz'));
  await act(async () => {
    await result.current.submit();
  });
  expect(result.current.error).toBe('Could not save');
  expect(result.current.draft).toMatchObject({ unit: 'juz', amount: 1 });
  expect(onSaved).not.toHaveBeenCalled();
  await act(async () => result.current.stepRead(1));
  expect(result.current.error).toBeNull();
});

it('saves the adhkar switch through the same Save', async () => {
  const save = jest.fn(() => Promise.resolve());
  const { result } = await renderHook(() => usePortionDraft(current, save));
  expect(result.current.dirty).toBe(false);
  await act(async () => result.current.setAdhkar(true));
  expect(result.current.dirty).toBe(true);
  expect(save).not.toHaveBeenCalled();
  await act(async () => {
    await result.current.submit();
  });
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ includeAdhkar: true }));
});

describe('a settings change that arrives while the page is open', () => {
  const newer: DailyPortionSettings = { ...current, unit: 'pages', amount: 2, ways: 'either', memorizeUnit: 'ayahs', memorizeAmount: 2 };

  it('follows the stored settings while the Learner has not edited anything', async () => {
    const save = jest.fn(() => Promise.resolve());
    const { result, rerender } = await renderHook((p: { c: DailyPortionSettings }) => usePortionDraft(p.c, save), {
      initialProps: { c: { ...current, unit: 'ayahs' as const, amount: 5 } },
    });
    expect(result.current.draft).toMatchObject({ ways: 'read', unit: 'ayahs', amount: 5 });
    await rerender({ c: newer });
    expect(result.current.draft).toMatchObject({ ways: 'either', unit: 'pages', amount: 2, memorizeAmount: 2 });
    // Nothing differs from what is stored, so Save does nothing and does not send the old values back.
    expect(result.current.dirty).toBe(false);
    await act(async () => {
      await result.current.submit();
    });
    expect(save).not.toHaveBeenCalled();
  });

  it('keeps the Learner’s own edits once they have made one', async () => {
    const save = jest.fn(() => Promise.resolve());
    const { result, rerender } = await renderHook((p: { c: DailyPortionSettings }) => usePortionDraft(p.c, save), {
      initialProps: { c: current },
    });
    await act(async () => result.current.stepRead(1));
    expect(result.current.dirty).toBe(true);
    await rerender({ c: newer });
    expect(result.current.draft).toMatchObject({ ways: 'read', unit: 'pages', amount: 3 });
  });

  it('can always save a first Daily Portion', async () => {
    const save = jest.fn(() => Promise.resolve());
    const { result } = await renderHook(() => usePortionDraft(null, save));
    expect(result.current.dirty).toBe(true);
    await act(async () => {
      await result.current.submit();
    });
    expect(save).toHaveBeenCalledTimes(1);
  });
});
