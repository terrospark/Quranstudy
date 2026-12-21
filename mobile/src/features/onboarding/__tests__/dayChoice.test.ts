import { dayChoiceFor, dayInput, goalFor } from '../dayChoice';

describe('dayChoiceFor', () => {
  it('read is one page a day', () => {
    expect(dayChoiceFor('read', false)).toEqual({
      ways: 'read', unit: 'pages', amount: 1, memorizeUnit: null, memorizeAmount: null, includeAdhkar: false,
    });
  });

  it('memorize is three new ayat a day', () => {
    expect(dayChoiceFor('memorize', false)).toEqual({
      ways: 'memorize', unit: 'ayahs', amount: 5, memorizeUnit: 'ayahs', memorizeAmount: 3, includeAdhkar: false,
    });
  });

  it('both is either one page or three ayat, and carries the adhkar switch', () => {
    expect(dayChoiceFor('both', true)).toEqual({
      ways: 'either', unit: 'pages', amount: 1, memorizeUnit: 'ayahs', memorizeAmount: 3, includeAdhkar: true,
    });
  });
});

describe('dayInput', () => {
  it('maps every field of a memorize day', () => {
    expect(dayInput(dayChoiceFor('memorize', true), 'Asia/Dubai')).toEqual({
      unit: 'ayahs', amount: 5, reminderTime: null, timezone: 'Asia/Dubai',
      ways: 'memorize', memorizeUnit: 'ayahs', memorizeAmount: 3, includeAdhkar: true,
    });
  });

  it('leaves the memorize fields out of a read day', () => {
    const input = dayInput(dayChoiceFor('read', false), 'UTC');
    expect(input).toEqual({ unit: 'pages', amount: 1, reminderTime: null, timezone: 'UTC', ways: 'read', includeAdhkar: false });
    expect('memorizeUnit' in input).toBe(false);
    expect('memorizeAmount' in input).toBe(false);
  });
});

describe('goalFor', () => {
  it.each([
    ['read', 'beginner', 'learn_to_read'],
    ['memorize', 'beginner', 'learn_to_read'],
    [null, 'beginner', 'learn_to_read'],
    ['memorize', 'some', 'memorize'],
    ['both', 'fluent', 'memorize'],
    ['memorize', null, 'memorize'],
    ['read', 'some', 'daily_reading'],
    ['read', 'fluent', 'daily_reading'],
    [null, 'fluent', 'daily_reading'],
    [null, null, 'daily_reading'],
  ] as const)('preset %s, level %s gives %s', (preset, level, goal) => {
    expect(goalFor(preset, level)).toBe(goal);
  });
});
