import { childPhoneOf } from '../childPhone';

jest.mock('../../api/queries', () => ({ useMe: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const learner = (ageBand: string, id = 'l1') => ({ id, ageBand });

describe('childPhoneOf', () => {
  it("is 'no' on a phone that is not a Child Device, whatever the profiles are", () => {
    expect(childPhoneOf(null, [learner('13_17')])).toBe('no');
  });

  it("is 'teen' only for 13 to 17", () => {
    expect(childPhoneOf('l1', [learner('13_17')])).toBe('teen');
    expect(childPhoneOf('l1', [learner('under_13')])).toBe('younger');
  });

  it('treats an age it does not know as a younger child', () => {
    // parseMe falls back to 18_plus for an age band it cannot read.
    expect(childPhoneOf('l1', [learner('18_plus')])).toBe('younger');
  });

  it("is 'unknown' until this phone's own Learner is loaded, never another Learner's age", () => {
    expect(childPhoneOf('l1', undefined)).toBe('unknown');
    expect(childPhoneOf('l1', [learner('13_17', 'l2')])).toBe('unknown');
  });
});
