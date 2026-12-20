import { showSelfLockRow } from '../settingsGroups';

const base = { guest: false, activeId: 'L1', available: true, childDevice: false };

describe('showSelfLockRow', () => {
  it('shows for a signed-in adult on an iPhone with Screen Time', () => {
    expect(showSelfLockRow(base)).toBe(true);
  });
  it('is hidden for a guest, with no Learner or without Screen Time', () => {
    expect(showSelfLockRow({ ...base, guest: true })).toBe(false);
    expect(showSelfLockRow({ ...base, activeId: null })).toBe(false);
    expect(showSelfLockRow({ ...base, available: false })).toBe(false);
  });
  it('is hidden on a Child Device (one lock per phone)', () => {
    expect(showSelfLockRow({ ...base, childDevice: true })).toBe(false);
  });
});
