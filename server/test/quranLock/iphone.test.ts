import { describe, expect, it } from 'vitest';
import { platformQuery } from '../../src/quranLock/iphone.js';

describe('platformQuery', () => {
  it('keeps a known platform', () => {
    expect(platformQuery.parse({ platform: 'ios' })).toEqual({ platform: 'ios' });
    expect(platformQuery.parse({ platform: 'android' })).toEqual({ platform: 'android' });
  });
  it('treats an unknown or missing platform as none, never an error', () => {
    expect(platformQuery.parse({ platform: 'windows' })).toEqual({});
    expect(platformQuery.parse({ platform: ['ios', 'ios'] })).toEqual({});
    expect(platformQuery.parse({})).toEqual({});
    expect(platformQuery.parse(undefined)).toEqual({});
  });
});
