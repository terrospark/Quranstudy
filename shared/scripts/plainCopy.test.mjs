import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// English copy reads plainly: short, concrete, no stock phrasing.
const BANNED = /\bjourneys?\b|\bgentl(e|y)\b|blessed moment|\bunlock(s|ed|ing)?\b|seamless|—/i;

// Keys allowed to match, each with the reason.
const ALLOWED = new Map([
  // A lone dash shown when a value is empty. It is a placeholder glyph, not an aside.
  ['noPoints', 'empty-value placeholder'],
]);

const en = JSON.parse(readFileSync(new URL('../strings/en.json', import.meta.url), 'utf8'));

function* walk(node, path = '') {
  for (const [key, value] of Object.entries(node)) {
    const full = path ? `${path}.${key}` : key;
    if (typeof value === 'string') yield [full, value];
    else if (value && typeof value === 'object') yield* walk(value, full);
  }
}

test('no English value uses banned words or em-dash asides', () => {
  const offenders = [];
  for (const [key, value] of walk(en)) {
    if (BANNED.test(value) && !ALLOWED.has(key)) offenders.push(`${key} = ${JSON.stringify(value)}`);
  }
  assert.deepEqual(offenders, []);
});

test('every allowlisted key still exists and still needs its exception', () => {
  const flat = new Map(walk(en));
  for (const key of ALLOWED.keys()) {
    assert.ok(flat.has(key), `${key} no longer exists, drop it from ALLOWED`);
    assert.ok(BANNED.test(flat.get(key)), `${key} no longer matches, drop it from ALLOWED`);
  }
});

test('the day-polish copy does not claim "first day"', () => {
  assert.doesNotMatch(en.todayScreen.makeItYoursBody, /first day/i);
});
