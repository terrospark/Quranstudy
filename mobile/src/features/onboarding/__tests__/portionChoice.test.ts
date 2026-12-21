import AsyncStorage from '@react-native-async-storage/async-storage';
import { clampPortion, PORTION_MAX, PORTION_START, stepPortion, usePortionChoice } from '../portionChoice';
import { dayChoiceFor } from '../dayChoice';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('portionChoice with juz', () => {
  it('allows 1 to 30 juz, starting at 1 and stepping by 1', () => {
    expect(PORTION_MAX.juz).toBe(30);
    expect(PORTION_START.juz).toBe(1);
    expect(clampPortion('juz', 99)).toBe(30);
    expect(clampPortion('juz', 0)).toBe(1);
    expect(stepPortion({ unit: 'juz', amount: 1 }, 1)).toEqual({ unit: 'juz', amount: 2 });
    expect(stepPortion({ unit: 'juz', amount: 30 }, 1)).toEqual({ unit: 'juz', amount: 30 });
  });
});

describe('the pending day', () => {
  beforeEach(() => usePortionChoice.setState({ pending: null }));

  it('keeps a day choice as given', () => {
    const day = dayChoiceFor('both', true);
    usePortionChoice.getState().setPending(day);
    expect(usePortionChoice.getState().pending).toEqual(day);
  });

  it('drops a choice that is not a day', () => {
    usePortionChoice.getState().setPending({ ways: 'sing' } as never);
    expect(usePortionChoice.getState().pending).toBeNull();
  });

  it('fills the memorize amount a memorize day needs', () => {
    usePortionChoice.getState().setPending({ ways: 'memorize', unit: 'ayahs', amount: 5, memorizeUnit: null, memorizeAmount: null, includeAdhkar: false });
    expect(usePortionChoice.getState().pending).toMatchObject({ ways: 'memorize', memorizeUnit: 'ayahs', memorizeAmount: 3 });
  });

  it('migrates a version 1 save to a reading day with the same amount', async () => {
    await AsyncStorage.setItem('jariya.onboarding.portion', JSON.stringify({ state: { pending: { unit: 'ayahs', amount: 7 } }, version: 1 }));
    await usePortionChoice.persist.rehydrate();
    expect(usePortionChoice.getState().pending).toEqual({
      ways: 'read', unit: 'ayahs', amount: 7, memorizeUnit: null, memorizeAmount: null, includeAdhkar: false,
    });
  });

  it('keeps a version 2 save', async () => {
    const day = dayChoiceFor('memorize', true);
    await AsyncStorage.setItem('jariya.onboarding.portion', JSON.stringify({ state: { pending: day }, version: 2 }));
    await usePortionChoice.persist.rehydrate();
    expect(usePortionChoice.getState().pending).toEqual(day);
  });
});
