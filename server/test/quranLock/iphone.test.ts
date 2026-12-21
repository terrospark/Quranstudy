import { describe, expect, it } from 'vitest';
import { enablingGate, platformQuery, strengthGate } from '../../src/quranLock/iphone.js';
import { putBody } from '../../src/quranLock/settingsInput.js';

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

describe('strengthGate', () => {
  it('refuses a Parent sending a strength', () => {
    expect(strengthGate({ isChildDevice: false, devicePlatform: 'ios' })).toMatchObject({
      status: 403,
      code: 'child_device_only',
    });
  });
  it('refuses a Child Device that is not an iPhone', () => {
    for (const devicePlatform of ['android', null] as const)
      expect(strengthGate({ isChildDevice: true, devicePlatform })).toMatchObject({
        status: 409,
        code: 'not_ios_device',
      });
  });
  it('lets an iPhone Child Device set it', () => {
    expect(strengthGate({ isChildDevice: true, devicePlatform: 'ios' })).toBeNull();
  });
});

describe('enablingGate', () => {
  it('refuses an iPhone that was never set up', () => {
    expect(enablingGate({ devicePlatform: 'ios', strength: null })).toMatchObject({
      status: 409,
      code: 'setup_on_device_required',
    });
  });
  it('lets a set-up iPhone through, and leaves Android alone', () => {
    expect(enablingGate({ devicePlatform: 'ios', strength: 'soft' })).toBeNull();
    expect(enablingGate({ devicePlatform: 'android', strength: null })).toBeNull();
    expect(enablingGate({ devicePlatform: null, strength: null })).toBeNull();
  });
});

describe('putBody iosStrength', () => {
  it('accepts firm and soft only', () => {
    expect(putBody.parse({ iosStrength: 'firm' })).toEqual({ iosStrength: 'firm' });
    expect(() => putBody.parse({ iosStrength: 'x' })).toThrow();
  });
});
