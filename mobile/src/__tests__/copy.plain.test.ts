// Plain strings are served by key with no entry in copy.ts; shaped entries still win.
import { copy } from '../copy';
import { plainKeys } from '../i18n/generated/catalog';

it('serves a plain string by its key', () => {
  expect(copy.search).toBe('Search');
});

it('keeps shaped entries: functions and groups are not replaced by plain text', () => {
  expect(typeof copy.daysCount).toBe('function');
  expect(copy.daysCount(2)).toBe('2 days');
  expect(typeof copy.stepLabel).toBe('object');
});

it('lists every plain string once alongside the shaped entries', () => {
  const keys = Object.keys(copy);
  expect(new Set(keys).size).toBe(keys.length);
  for (const k of plainKeys) expect(keys).toContain(k);
  expect(keys).toContain('daysCount');
});

it('has nothing for a name that is not a string key', () => {
  expect((copy as Record<string, unknown>).noSuchString).toBeUndefined();
  expect('noSuchString' in copy).toBe(false);
});

it('cannot be written to', () => {
  try {
    (copy as unknown as Record<string, string>).search = 'x';
  } catch {
    // Strict-mode callers get a TypeError; either way the text is untouched.
  }
  expect(copy.search).toBe('Search');
});
