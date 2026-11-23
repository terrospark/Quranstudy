import { describe, expect, it } from 'vitest';
import { pinErrorReply } from '../../src/child/parentPin.js';

describe('pinErrorReply', () => {
  it('maps each result to status', () => {
    expect(pinErrorReply('locked').status).toBe(429);
    expect(pinErrorReply('wrong_pin').status).toBe(401);
    expect(pinErrorReply('no_pin').status).toBe(409);
  });

  it('uses the stable error codes', () => {
    expect(pinErrorReply('locked').body).toMatchObject({ error: { code: 'locked' } });
    expect(pinErrorReply('wrong_pin').body).toMatchObject({ error: { code: 'wrong_pin' } });
    expect(pinErrorReply('no_pin').body).toMatchObject({ error: { code: 'parent_pin_required' } });
  });
});
