import { setLayoutDirection } from '../layoutDirection.web';

// On the web there is no I18nManager.isRTL and no app restart: the direction is the page's `dir`,
// which takes effect at once. Saying "restart needed" there made the language picker's Continue
// call Alert.alert, which does nothing in a browser, so the button seemed dead.
const root = { dir: '' };
beforeEach(() => {
  root.dir = '';
  (globalThis as { document?: unknown }).document = { documentElement: root };
});
afterEach(() => {
  delete (globalThis as { document?: unknown }).document;
});

it('never asks for a restart on the web', () => {
  expect(setLayoutDirection(false)).toEqual({ needsRestart: false });
  expect(setLayoutDirection(true)).toEqual({ needsRestart: false });
});

it('points the page at the chosen direction', () => {
  setLayoutDirection(true);
  expect(root.dir).toBe('rtl');
  setLayoutDirection(false);
  expect(root.dir).toBe('ltr');
});

it('does not throw without a document (static render)', () => {
  delete (globalThis as { document?: unknown }).document;
  expect(setLayoutDirection(true)).toEqual({ needsRestart: false });
});
