import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { TodayBarSwift } from '../../../screens/today/TodayBarSwift';
import { NICHE } from '../niche';
import { StarRule } from '../StarRule';
import { TodayHeader } from '../TodayHeader';
import { TodayRow } from '../TodayRow';

jest.mock('../../prayer/usePrayerData', () => ({ useHijri: () => null }));

it('the arch is a true half-circle on top and soft at the foot', () => {
  expect(NICHE.top * 2).toBe(NICHE.width);
  expect(NICHE.foot).toBeLessThan(NICHE.top);
  expect(NICHE.height).toBeGreaterThan(NICHE.width);
});

it('a React Native Today row draws its icon in the arched niche', async () => {
  await render(<TodayRow testID="row" icon="chevron" tone="gold" subtitle="Sub" title="Title" label="Row" onPress={() => {}} />);
  const style = StyleSheet.flatten(screen.getByTestId('today-row-niche', { includeHiddenElements: true }).props.style);
  expect(style).toMatchObject({ width: NICHE.width, height: NICHE.height, borderTopLeftRadius: NICHE.top, borderBottomRightRadius: NICHE.foot });
});

it('the greeting stands over a star rule that screen readers skip (React Native)', async () => {
  await render(<TodayHeader date={new Date(2026, 11, 16)} name="Amina" />);
  expect(screen.queryByTestId('today-star-rule')).toBeNull();
  expect(screen.getByTestId('today-star-rule', { includeHiddenElements: true })).toBeTruthy();
});

it('the SwiftUI greeting has the same rule, hidden from VoiceOver', async () => {
  await render(<TodayBarSwift date={new Date(2026, 11, 16)} name="Amina" />);
  const rule = screen.getByTestId('today-star-rule', { includeHiddenElements: true });
  expect(rule.props.modifiers).toEqual(expect.arrayContaining([expect.objectContaining({ $type: 'accessibilityHidden', params: [true] })]));
});

it('the rule draws alone', async () => {
  await render(<StarRule />);
  expect(screen.getByTestId('today-star-rule', { includeHiddenElements: true })).toBeTruthy();
});
