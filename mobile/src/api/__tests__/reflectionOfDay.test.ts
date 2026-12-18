import fs from 'fs';
import path from 'path';
import list from '../reflections.json';
import { dateAfter, reflectionOn } from '../reflectionOfDay';

describe('reflectionOn', () => {
  // Worked out by the server's own code (server/src/reflections/reflections.ts) for these dates.
  const server: Record<string, string> = {
    '2026-01-01': '103:1-103:3',
    '2026-01-02': '93:3-93:5',
    '2026-03-01': '31:17-31:17',
    '2026-03-04': '8:2-8:2',
    '2026-12-18': '94:5-94:6',
    '2027-02-28': '14:7-14:7',
    '2027-07-15': '25:63-25:63',
    '2028-02-29': '3:200-3:200',
    '2025-12-31': '3:159-3:159',
  };

  it.each(Object.entries(server))('picks what the server picks on %s', (date, want) => {
    const r = reflectionOn(date);
    expect(`${r?.from}-${r?.to}`).toBe(want);
  });

  it('never shows the same reflection two days running, across cycles', () => {
    let date = '2026-01-01';
    let prev = reflectionOn(date)?.from;
    for (let i = 0; i < list.entries.length * 3; i++) {
      date = dateAfter(date, 1);
      const cur = reflectionOn(date)?.from;
      expect(cur).not.toBe(prev);
      prev = cur;
    }
  });

  it('gives null for a malformed date or an empty list', () => {
    expect(reflectionOn('18-12-2026')).toBeNull();
    expect(reflectionOn('2026-12-18', [])).toBeNull();
  });

  it("keeps the app's list the same as the server's", () => {
    const serverFile = path.join(__dirname, '..', '..', '..', '..', 'server', 'content', 'reflections.json');
    const onServer = JSON.parse(fs.readFileSync(serverFile, 'utf8')) as { entries: unknown[] };
    expect(list.entries).toEqual(onServer.entries);
  });

  it('holds references only, never Quran text', () => {
    for (const e of list.entries as Record<string, unknown>[]) {
      expect(Object.keys(e).every((k) => k === 'from' || k === 'to')).toBe(true);
      expect(String(e.from)).toMatch(/^\d{1,3}:\d{1,3}$/);
    }
  });
});

describe('dateAfter', () => {
  it('crosses months, years and leap days', () => {
    expect(dateAfter('2026-12-31', 1)).toBe('2027-01-01');
    expect(dateAfter('2028-02-28', 1)).toBe('2028-02-29');
    expect(dateAfter('2026-03-01', -1)).toBe('2026-02-28');
  });
});
