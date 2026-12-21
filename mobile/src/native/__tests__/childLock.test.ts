type Setup = { os: 'ios' | 'android'; flag: boolean; module: { isSupported(): boolean } | null };

function available({ os, flag, module }: Setup): boolean {
  let result = false;
  jest.isolateModules(() => {
    jest.doMock('react-native', () => ({ Platform: { OS: os } }));
    jest.doMock('expo-modules-core', () => ({ requireOptionalNativeModule: () => module }));
    jest.doMock('../../config', () => ({ config: { quranLockChildEnabled: flag } }));
    result = (jest.requireActual('../childLock') as typeof import('../childLock')).isChildLockAvailable();
  });
  jest.dontMock('react-native');
  return result;
}

describe('isChildLockAvailable', () => {
  const supported = { isSupported: () => true };
  it('is true on iOS with the module and the flag', () => {
    expect(available({ os: 'ios', flag: true, module: supported })).toBe(true);
  });
  it('is false on Android', () => {
    expect(available({ os: 'android', flag: true, module: supported })).toBe(false);
  });
  it('is false without the flag', () => {
    expect(available({ os: 'ios', flag: false, module: supported })).toBe(false);
  });
  it('is false without the module', () => {
    expect(available({ os: 'ios', flag: true, module: null })).toBe(false);
    expect(available({ os: 'ios', flag: true, module: { isSupported: () => false } })).toBe(false);
  });
});
