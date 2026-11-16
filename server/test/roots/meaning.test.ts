import { describe, expect, it } from 'vitest';
import { cleanGloss, meaningOf } from '../../src/roots/routes.js';

describe('root meaning', () => {
  it('drops leading articles, pronouns and conjunctions so near-duplicates merge', () => {
    expect(
      meaningOf(['a reward', 'reward', 'their reward', 'and a reward', '(is) his reward']),
    ).toEqual(['reward']);
    expect(
      meaningOf(['All praises and thanks', '(the) praise', 'the Praiseworthy', 'praiseworthy']),
    ).toEqual(['praiseworthy', 'all praises and thanks', 'praise']);
  });

  it('keeps a gloss that is only a little word', () => {
    expect(cleanGloss('He')).toBe('he');
    expect(cleanGloss('(of) Allah')).toBe('allah');
    expect(cleanGloss('and the')).toBe('and the');
  });
});
