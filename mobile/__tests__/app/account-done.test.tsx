import { fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import type { ComponentType } from 'react';
import { Text } from 'react-native';
import About from '../../app/account/about';
import Privacy from '../../app/account/privacy';
import WhatsNew from '../../app/account/whats-new';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

it.each<[string, ComponentType]>([
  ['account/about', About],
  ['account/privacy', Privacy],
  ['account/whats-new', WhatsNew],
])('%s opened by a link: Done goes to Today, as there is nothing to go back to', async (route, Screen) => {
  await renderRouter({ [route]: Screen, today: () => <Text>today page</Text> }, { initialUrl: `/${route}` });
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  expect(screen.getByText('today page')).toBeTruthy();
});
