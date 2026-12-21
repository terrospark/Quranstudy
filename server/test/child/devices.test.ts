import { describe, expect, it } from 'vitest';
import { childMayCall } from '../../src/child/devices.js';

const own = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';

describe('childMayCall', () => {
  it('lets a child device reach its own grammar and Quran lessons', () => {
    for (const [method, path] of [
      ['GET', `/v1/learners/${own}/grammar/progress`],
      ['POST', `/v1/learners/${own}/grammar/items/abc/review`],
      ['GET', `/v1/learners/${own}/quran-lessons`],
      ['GET', `/v1/learners/${own}/quran-lessons/unlocked`],
      ['POST', `/v1/learners/${own}/quran-lessons/l1/complete`],
      ['GET', `/v1/learners/${own}/daily-portion`],
      // A batch is let through; each path in it is checked on its own.
      ['POST', '/v1/batch'],
      ['POST', '/v1/child/verify-pin'],
      ['POST', '/v1/child/sign-out'],
    ] as const) {
      expect(childMayCall(method, path, own), `${method} ${path}`).toBe(true);
    }
  });

  it("keeps a child device out of another learner's areas and family routes", () => {
    for (const [method, path] of [
      ['GET', `/v1/learners/${other}/grammar/progress`],
      ['GET', `/v1/learners/${other}/quran-lessons`],
      ['GET', `/v1/learners/${own}/login`],
      ['POST', `/v1/learners/${own}/pairings`],
      ['GET', `/v1/learners/${own}/grammarx`],
      ['GET', '/v1/learners'],
      ['DELETE', '/v1/me'],
    ] as const) {
      expect(childMayCall(method, path, own), `${method} ${path}`).toBe(false);
    }
  });
});
