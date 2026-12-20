import { quranLockNative } from '../../../native/quranLock';
import { clearChildLockLocal } from '../child/bridge';
import { clearSelfLockLocal } from '../self/bridge';
import { clearQuranLockLocal } from '../clearLocal';

jest.mock('../../../native/quranLock', () => ({ quranLockNative: { clear: jest.fn(async () => undefined) } }));
jest.mock('../self/bridge', () => ({ clearSelfLockLocal: jest.fn() }));
jest.mock('../child/bridge', () => ({ clearChildLockLocal: jest.fn() }));

describe('clearQuranLockLocal (sign-out)', () => {
  it('stops the Android lock and clears the iPhone self-lock', () => {
    clearQuranLockLocal();
    expect(quranLockNative.clear).toHaveBeenCalledTimes(1);
    expect(clearSelfLockLocal).toHaveBeenCalledTimes(1);
    expect(clearChildLockLocal).toHaveBeenCalledTimes(1);
  });
});
