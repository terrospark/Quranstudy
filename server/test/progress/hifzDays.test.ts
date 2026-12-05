import { describe, expect, it } from 'vitest';
import { addHifzDay } from '../../src/progress/hifzDays.js';

/** A fake connection that records statements and fails the insert when asked. */
function fakeQ(failInsert: boolean) {
  const sql: string[] = [];
  return {
    sql,
    q: {
      query: async (text: string) => {
        sql.push(text.trim().split(/\s+/).slice(0, 3).join(' ').toLowerCase());
        if (failInsert && /insert into hifz_days/i.test(text))
          throw new Error('relation "hifz_days" does not exist');
        return { rows: [], rowCount: 0 };
      },
    } as never,
  };
}

describe('addHifzDay', () => {
  it('adds the day inside a savepoint', async () => {
    const f = fakeQ(false);
    await addHifzDay(f.q, 'l1', '2026-12-05', 3);
    expect(f.sql).toEqual([
      'savepoint hifz_day',
      'insert into hifz_days',
      'release savepoint hifz_day',
    ]);
  });

  it('never fails the caller: a failed write rolls back to the savepoint', async () => {
    const f = fakeQ(true);
    await expect(addHifzDay(f.q, 'l1', '2026-12-05', 3)).resolves.toBeUndefined();
    expect(f.sql).toEqual(['savepoint hifz_day', 'insert into hifz_days', 'rollback to savepoint']);
  });

  it('writes nothing for zero ayat', async () => {
    const f = fakeQ(false);
    await addHifzDay(f.q, 'l1', '2026-12-05', 0);
    expect(f.sql).toEqual([]);
  });
});
