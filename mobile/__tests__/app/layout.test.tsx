import { Text } from 'react-native';
import { renderRouter } from 'expo-router/testing-library';

import RootLayout from '../../app/_layout';

jest.mock('expo-font', () => ({
  ...jest.requireActual('expo-font'),
  useFonts: () => [true, null],
}));

it('renders the routed screen inside the root layout', async () => {
  const { findByText } = await renderRouter({
    _layout: RootLayout,
    index: () => <Text>ok</Text>,
  });
  expect(await findByText('ok')).toBeTruthy();
});
