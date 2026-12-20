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
  timezone: 'Africa/Lagos',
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
