import { hasWidgets, publishWidgets, resetWidgetsForTests } from '../jariyaWidgets';

const mockRequire = jest.fn();
jest.mock('expo-modules-core', () => ({ requireOptionalNativeModule: (name: string) => mockRequire(name) }));

beforeEach(() => {
  resetWidgetsForTests();
  mockRequire.mockReset();
});

test('a build without the module does nothing, even when asking for it throws', () => {
  mockRequire.mockReturnValue(null);
  expect(hasWidgets()).toBe(false);
  expect(() => publishWidgets({ look: {} })).not.toThrow();
  resetWidgetsForTests();
  mockRequire.mockImplementation(() => {
    throw new Error('no module');
  });
  expect(hasWidgets()).toBe(false);
});

test('sends only the parts that changed, and leaves unknown ones as they are', () => {
  const update = jest.fn();
  mockRequire.mockReturnValue({ update });
  publishWidgets({ look: { rtl: false }, prayer: [1], portion: null });
  expect(update).toHaveBeenLastCalledWith({ look: '{"rtl":false}', prayer: '[1]' });
  publishWidgets({ look: { rtl: false }, prayer: [2] });
  expect(update).toHaveBeenLastCalledWith({ prayer: '[2]' });
  publishWidgets({ prayer: [2] });
  expect(update).toHaveBeenCalledTimes(2);
});

test('a failed write is tried again next time', () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  const update = jest.fn().mockImplementationOnce(() => {
    throw new Error('full');
  });
  mockRequire.mockReturnValue({ update });
  publishWidgets({ prayer: [1] });
  publishWidgets({ prayer: [1] });
  expect(update).toHaveBeenCalledTimes(2);
  warn.mockRestore();
});
