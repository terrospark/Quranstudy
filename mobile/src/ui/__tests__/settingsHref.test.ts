import { settingsHref } from '../settingsHref';

it('sends a child device to the child menu', () => {
  expect(settingsHref(true)).toBe('/child-menu');
});

it('sends everyone else to Settings', () => {
  expect(settingsHref(false)).toBe('/settings');
});
