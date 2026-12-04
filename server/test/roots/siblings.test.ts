import { describe, expect, it } from 'vitest';
import { pickSiblings, properNames } from '../../src/roots/routes.js';

describe('pickSiblings', () => {
  const row = (lemma: string | null, gloss: string | null) => ({ lemma, gloss });

  it('gives the four most frequent other words of the root, skipping the word itself', () => {
    const rows = [
      row('z', 'rare'),
      row('a', 'one'),
      row('a', 'one'),
      row('d', 'four'),
      row('d', 'four'),
      row('b', 'two'),
      row('b', 'two'),
      row('c', 'three'),
      row('c', 'three'),
      row('c', 'three'),
      row('self', 'me'),
      row('self', 'me'),
      row('self', 'me'),
      row('self', 'me'),
    ];
    expect(pickSiblings(rows, 'self')).toEqual([
      { lemma: 'c', meaning: 'three' },
      { lemma: 'a', meaning: 'one' },
      { lemma: 'b', meaning: 'two' },
      { lemma: 'd', meaning: 'four' },
    ]);
  });

  it('passes over siblings with no meaning', () => {
    const rows = [
      row('a', null),
      row('a', null),
      row('a', null),
      row('b', 'two'),
      row('c', 'three'),
    ];
    expect(pickSiblings(rows, 'x').map((s) => s.lemma)).toEqual(['b', 'c']);
  });

  it('writes the name of God as a name in sibling meanings', () => {
    expect(pickSiblings([row('a', 'o allah')], 'x')).toEqual([{ lemma: 'a', meaning: 'o Allah' }]);
  });
});

describe('properNames', () => {
  it('capitalises allah as a whole word only', () => {
    expect(properNames('allah, god')).toBe('Allah, god');
    expect(properNames('ALLAH')).toBe('Allah');
    expect(properNames('callahan')).toBe('callahan');
  });
});
