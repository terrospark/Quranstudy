import { StyleSheet, Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { SettingsGroup, SettingsRow } from '../SettingsGroup';
import { destructiveButton } from '../destructive';
import { shape } from '../../theme/shape';
import { palette } from '../../theme/palettes';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const icon = <Text>i</Text>;

it('rows have an icon, label, hint and chevron and are at least 52 high', async () => {
  await render(
    <SettingsGroup title="About">
      <SettingsRow icon={icon} label="Privacy policy" hint="What we keep" onPress={() => {}} />
      <SettingsRow icon={icon} label="Reduce glass" trailing={<Text>sw</Text>} />
    </SettingsGroup>,
  );
  const row = screen.getByRole('button', { name: 'Privacy policy' });
  expect(StyleSheet.flatten(row.props.style).minHeight).toBeGreaterThanOrEqual(52);
  expect(screen.getByText('What we keep')).toBeTruthy();
  expect(screen.getAllByText('i')).toBeTruthy();
  expect(screen.getAllByTestId('settings-chevron')).toHaveLength(1);
  expect(screen.getAllByTestId('settings-separator')).toHaveLength(1);
});

it('groups appear in order', async () => {
  await render(
    <>
      <SettingsGroup title="Appearance">
        <SettingsRow icon={icon} label="Theme" />
      </SettingsGroup>
      <SettingsGroup title="Family and account">
        <SettingsRow icon={icon} label="Profiles" onPress={() => {}} />
      </SettingsGroup>
    </>,
  );
  const titles = screen.getAllByRole('header').map((h) => h.props.children);
  expect(titles).toEqual(['Appearance', 'Family and account']);
});

it('disabled Delete everything is outlined with muted text at full opacity', () => {
  const j = palette('noor', false);
  const off = destructiveButton(j, false);
  expect(off.button).toMatchObject({ borderColor: j.outline, opacity: 1 });
  expect(off.ink).toBe(j.muted);
  const on = destructiveButton(j, true);
  expect(on.button.borderColor).toBe(j.error);
  expect(on.ink).toBe(j.error);
});

it('a pressable is not rendered for a row without an action', async () => {
  await render(
    <SettingsGroup title="G">
      <SettingsRow icon={icon} label="Plain" />
    </SettingsGroup>,
  );
  expect(screen.queryByRole('button')).toBeNull();
});

it('uses shared paper metrics: the shared card shape, 56-high rows, the UI face, a short divider', async () => {
  await render(
    <SettingsGroup title="About">
      <SettingsRow icon={icon} label="Privacy policy" hint="What we keep" onPress={() => {}} />
      <SettingsRow icon={icon} label="Reduce glass" trailing={<Text>sw</Text>} />
    </SettingsGroup>,
  );
  const j = palette('lapis', false);
  const card = StyleSheet.flatten(screen.getByTestId('settings-card').props.style);
  expect(card).toMatchObject({ borderRadius: shape.cardRadius, borderWidth: StyleSheet.hairlineWidth, backgroundColor: j.card, borderColor: j.cardBorder });
  const row = screen.getByRole('button', { name: 'Privacy policy' });
  expect(StyleSheet.flatten(row.props.style).minHeight).toBe(56);
  expect(StyleSheet.flatten(screen.getByText('Privacy policy').props.style)).toMatchObject({ fontFamily: 'InstrumentSans-Regular', fontWeight: undefined, fontSize: 17 });
  expect(StyleSheet.flatten(screen.getByText('What we keep').props.style)).toMatchObject({ fontFamily: 'InstrumentSans-Regular', fontWeight: undefined, fontSize: 14, color: j.muted });
  expect(StyleSheet.flatten(screen.getByText('About').props.style)).toMatchObject({
    fontFamily: 'InstrumentSans-Medium',
    fontWeight: undefined,
    fontSize: 13,
  });
  expect(StyleSheet.flatten(screen.getByText('About').props.style).textTransform).toBeUndefined();
  expect(StyleSheet.flatten(screen.getByTestId('settings-separator').props.style).marginLeft).toBe(54);
});
