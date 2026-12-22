// node --test tools/voice/readers.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { shareLines } from './readers.mjs';

const lines = JSON.parse(readFileSync(new URL('./lines.json', import.meta.url), 'utf8'));

test('every line has one reader, and both are heard in every lesson', () => {
  const by = new Map();
  for (const l of lines) {
    assert.ok(l.reader === 'm' || l.reader === 'w', l.text);
    for (const id of new Set(l.where.map((w) => w.split('.')[0]))) by.set(id, (by.get(id) ?? new Set()).add(l.reader));
  }
  for (const [id, who] of by) assert.equal(who.size, 2, id);
});

test('a line keeps its reader when the lines are shared out again', () => {
  const kept = Object.fromEntries(lines.map((l) => [l.key, l.reader]));
  const fewer = lines.filter((_, i) => i % 3);
  const again = shareLines(fewer, kept);
  for (const l of fewer) assert.equal(again.get(l.key), l.reader);
});
