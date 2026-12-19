import { quranLockNative } from '../../../native/quranLock';
import { clearSelfLockLocal } from '../self/bridge';
import { clearQuranLockLocal } from '../clearLocal';

jest.mock('../../../native/quranLock', () => ({ quranLockNative: { clear: jest.fn(async () => undefined) } }));
jest.mock('../self/bridge', () => ({ clearSelfLockLocal: jest.fn() }));

describe('clearQuranLockLocal (sign-out)', () => {
  it('stops the Android lock and clears the iPhone self-lock', () => {
    clearQuranLockLocal();
    expect(quranLockNative.clear).toHaveBeenCalledTimes(1);
    expect(clearSelfLockLocal).toHaveBeenCalledTimes(1);
  });
});
