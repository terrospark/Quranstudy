import { render, screen } from '@testing-library/react-native';
import { TAJWEED_RULES } from '../tajweed';
import { TajweedLegend } from '../TajweedLegend';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

it('shows every Tajweed rule in the colour key', async () => {
  await render(<TajweedLegend />);
  expect(screen.getByTestId('tajweed-legend')).toBeTruthy();
  for (const { rule, name, description } of TAJWEED_RULES) {
    expect(screen.getByTestId(`tajweed-rule-${rule}`)).toBeTruthy();
    expect(screen.getByText(name)).toBeTruthy();
    expect(screen.getByText(description)).toBeTruthy();
  }
});
