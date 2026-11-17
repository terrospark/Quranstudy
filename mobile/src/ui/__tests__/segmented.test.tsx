import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { Segmented } from '../Segmented';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const opts = (labels: string[]) => labels.map((l) => ({ value: l, label: l }));

it('lays four or more options out two per row so labels keep whole words', async () => {
  await render(
    <Segmented
      label="Main goal"
      options={opts(['Learn to read', 'Understand', 'Memorize', 'Daily reading'])}
      value="Understand"
      onChange={() => {}}
    />,
  );
  const grid = screen.getByTestId('segmented-grid');
  expect(StyleSheet.flatten(grid.props.style).flexWrap).toBe('wrap');
  const segment = StyleSheet.flatten(screen.getByRole('radio', { name: 'Understand' }).props.style);
  expect(segment.flexBasis).toBe('48%');
  expect(segment.minHeight).toBe(56);
  const label = screen.getByText('Understand');
  expect(label.props.numberOfLines).toBe(2);
  expect(label.props.adjustsFontSizeToFit).toBe(true);
  expect(label.props.minimumFontScale).toBe(0.8);
});

it('keeps three options on one row', async () => {
  await render(
    <Segmented label="Unit" options={opts(['Ayat', 'Pages', 'Minutes'])} value="Ayat" onChange={() => {}} />,
  );
  expect(screen.queryByTestId('segmented-grid')).toBeNull();
});
