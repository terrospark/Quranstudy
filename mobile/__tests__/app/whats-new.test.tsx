import { screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import WhatsNew from '../../app/account/whats-new';
import { WHATS_NEW } from '../../src/features/account/whatsNew';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

it('lists the four sections, newest first, with their first item', async () => {
  await renderRouter({ 'account/whats-new': WhatsNew }, { initialUrl: '/account/whats-new' });
  expect(WHATS_NEW.map((s) => s.title)).toEqual(['At home on your phone', 'New look: Sand', 'Daily session', 'Root words']);
  for (const section of WHATS_NEW) {
    expect(screen.getByText(section.title)).toBeTruthy();
    expect(section.items.length).toBeGreaterThanOrEqual(3);
    expect(screen.getByText(section.items[0], { exact: false })).toBeTruthy();
  }
  expect(screen.getByRole('button', { name: 'Done' })).toBeTruthy();
});
