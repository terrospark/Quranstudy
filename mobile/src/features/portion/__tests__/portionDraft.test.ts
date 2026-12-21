import type { DailyPortionSettings } from '../../../api/types';
import {
  draftFromSettings,
  draftSummary,
  draftToInput,
  paceLine,
  pickAdhkar,
  pickReadUnit,
  pickMemorizeUnit,
  pickWays,
  stepMemorize,
  stepRead,
} from '../portionDraft';

const settings = (over: Partial<DailyPortionSettings> = {}): DailyPortionSettings => ({
  unit: 'pages',
  amount: 2,
  ways: 'read',
  memorizeUnit: null,
  memorizeAmount: null,
  memorizeStartPosition: null,
  reminderTime: '06:30',
  timezone: 'Africa/Lagos', includeAdhkar: false,
  ...over,
});

describe('draftFromSettings', () => {
  it('starts a Learner with no goal on reading 5 ayat, memorizing 3', () => {
    expect(draftFromSettings(null)).toMatchObject({
      ways: 'read',
      unit: 'ayahs',
      amount: 5,
      memorizeUnit: 'ayahs',
      memorizeAmount: 3,
    });
  });

  it('prefills what is saved and fills the memorize side from its defaults', () => {
    expect(draftFromSettings(settings())).toMatchObject({ ways: 'read', unit: 'pages', amount: 2, memorizeUnit: 'ayahs', memorizeAmount: 3 });
    expect(draftFromSettings(settings({ ways: 'either', memorizeUnit: 'pages', memorizeAmount: 2 }))).toMatchObject({
      ways: 'either',
      memorizeUnit: 'pages',
      memorizeAmount: 2,
    });
  });
});

describe('choices', () => {
  it('takes minutes off the table when memorizing is part of the day', () => {
    const d = draftFromSettings(settings({ unit: 'minutes', amount: 20 }));
    expect(pickWays(d, 'read')).toMatchObject({ unit: 'minutes', amount: 20 });
    expect(pickWays(d, 'either')).toMatchObject({ ways: 'either', unit: 'ayahs', amount: 5 });
    expect(pickWays(d, 'memorize')).toMatchObject({ ways: 'memorize', unit: 'ayahs', amount: 5 });
  });

  it('a new unit starts at its own start amount', () => {
    const d = draftFromSettings(settings());
    expect(pickReadUnit(d, 'juz')).toMatchObject({ unit: 'juz', amount: 1 });
    expect(pickReadUnit(d, 'ayahs')).toMatchObject({ unit: 'ayahs', amount: 5 });
    expect(pickMemorizeUnit(d, 'pages')).toMatchObject({ memorizeUnit: 'pages', memorizeAmount: 1 });
  });

  it('steps within the limits', () => {
    const d = draftFromSettings(settings({ unit: 'juz', amount: 30 }));
    expect(stepRead(d, 1).amount).toBe(30);
    expect(stepRead(draftFromSettings(settings({ unit: 'pages', amount: 1 })), -1).amount).toBe(1);
    expect(stepRead(draftFromSettings(settings({ unit: 'minutes', amount: 10 })), 1).amount).toBe(15);
    const m = draftFromSettings(settings({ ways: 'memorize', memorizeUnit: 'pages', memorizeAmount: 5 }));
    expect(stepMemorize(m, 1).memorizeAmount).toBe(5);
    expect(stepMemorize(m, -1).memorizeAmount).toBe(4);
    const a = draftFromSettings(settings({ ways: 'memorize', memorizeUnit: 'ayahs', memorizeAmount: 30 }));
    expect(stepMemorize(a, 1).memorizeAmount).toBe(30);
  });
});

describe('what is shown and sent', () => {
  it('words the summary like a sentence for each way', () => {
    expect(draftSummary(draftFromSettings(settings()))).toBe('Each day: read 2 pages.');
    expect(draftSummary(draftFromSettings(settings({ ways: 'memorize', memorizeUnit: 'ayahs', memorizeAmount: 3 })))).toBe(
      'Each day: memorize 3 ayat.',
    );
    expect(draftSummary(draftFromSettings(settings({ ways: 'either', memorizeUnit: 'ayahs', memorizeAmount: 3 })))).toBe(
      'Each day: read 2 pages, or memorize 3 ayat. The first one you finish completes your day.',
    );
  });

  it('gives a pace line for reading and for memorizing', () => {
    const d = draftFromSettings(settings({ unit: 'pages', amount: 2, ways: 'either', memorizeUnit: 'ayahs', memorizeAmount: 3 }));
    expect(paceLine('read', d)).toBe('At this pace you read the whole Qur’an in about 10 months.');
    expect(paceLine('memorize', d)).toBe('At this pace you memorize the whole Qur’an in about 5.7 years.');
    expect(paceLine('read', draftFromSettings(settings({ unit: 'minutes', amount: 10 })))).toBeNull();
  });

  it('sends the way and only the memorize side that is in use, keeping reminder and timezone', () => {
    const current = settings();
    expect(draftToInput(draftFromSettings(current), current)).toEqual({
      unit: 'pages',
      amount: 2,
      reminderTime: '06:30',
      timezone: 'Africa/Lagos',
    });
    const either = pickWays(draftFromSettings(current), 'either');
    expect(draftToInput({ ...either, readStart: '2:1', memorizeStart: '3:1' }, current)).toMatchObject({
      ways: 'either',
      memorizeUnit: 'ayahs',
      memorizeAmount: 3,
      startPosition: '2:1',
      memorizeStartPosition: '3:1',
    });
  });

  it('uses the device timezone when nothing is saved yet', () => {
    const input = draftToInput(draftFromSettings(null), null);
    expect(input.reminderTime).toBeNull();
    expect(typeof input.timezone).toBe('string');
    expect(input.timezone.length).toBeGreaterThan(0);
  });
});

describe('the adhkar switch', () => {
  it('starts from what is saved, off with no goal yet', () => {
    expect(draftFromSettings(null).includeAdhkar).toBe(false);
    expect(draftFromSettings(settings()).includeAdhkar).toBe(false);
    expect(draftFromSettings(settings({ includeAdhkar: true })).includeAdhkar).toBe(true);
  });

  it('sends the choice only when it changed', () => {
    const off = settings();
    expect(draftToInput(draftFromSettings(off), off)).not.toHaveProperty('includeAdhkar');
    expect(draftToInput(pickAdhkar(draftFromSettings(off), true), off)).toMatchObject({ includeAdhkar: true });
    const on = settings({ includeAdhkar: true });
    expect(draftToInput(draftFromSettings(on), on)).not.toHaveProperty('includeAdhkar');
    expect(draftToInput(pickAdhkar(draftFromSettings(on), false), on)).toMatchObject({ includeAdhkar: false });
  });

  it('is sent on a first Daily Portion only when on', () => {
    expect(draftToInput(draftFromSettings(null), null)).not.toHaveProperty('includeAdhkar');
    expect(draftToInput(pickAdhkar(draftFromSettings(null), true), null)).toMatchObject({ includeAdhkar: true });
  });
});
