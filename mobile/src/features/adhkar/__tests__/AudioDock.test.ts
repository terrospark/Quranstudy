import { dockState } from '../AudioDock';

describe('dockState', () => {
  it('is idle for a dhikr nothing is playing', () => {
    expect(dockState({ current: null, sounding: false, failed: null }, 5)).toBe('idle');
    expect(dockState({ current: 6, sounding: true, failed: null }, 5)).toBe('idle');
  });

  it('is loading while its recording is asked for and not yet heard, then playing', () => {
    expect(dockState({ current: 5, sounding: false, failed: null }, 5)).toBe('loading');
    expect(dockState({ current: 5, sounding: true, failed: null }, 5)).toBe('playing');
  });

  it('is failed for the dhikr that failed, and for no other', () => {
    expect(dockState({ current: null, sounding: false, failed: 5 }, 5)).toBe('failed');
    expect(dockState({ current: null, sounding: false, failed: 5 }, 6)).toBe('idle');
  });

  it('is not loading for a dhikr that has failed, even before the voice stops', () => {
    expect(dockState({ current: 5, sounding: false, failed: 5 }, 5)).toBe('failed');
  });
});
