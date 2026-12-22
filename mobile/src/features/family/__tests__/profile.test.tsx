import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import type { DailyPortionDay } from '../../../api/family';
import { HistoryDots } from '../HistoryDots';
import { JourneyStones, stonesFitAcross } from '../JourneyStones';
import { ProfileHeader } from '../ProfileHeader';
import { SettingCard } from '../SettingCard';
import { StatTiles } from '../StatTiles';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 393, height: 852, scale: 3, fontScale: 1 }),
}));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn() } }));

beforeEach(() => jest.clearAllMocks());

describe('ProfileHeader', () => {
  it('shows the initial, the name and the age band with the stage', async () => {
    const onEdit = jest.fn();
    await render(<ProfileHeader name="yusuf" ageBand="13_17" level="reads_slowly" onEdit={onEdit} />);
    expect(screen.getByText('Y', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('yusuf')).toBeTruthy();
    expect(screen.getByText('13 to 17 · Reading slowly')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Edit name' }));
    expect(onEdit).toHaveBeenCalled();
  });
});

describe('StatTiles', () => {
  it('draws one tile per stat with a spoken label', async () => {
    await render(<StatTiles
        stats={[
          { figure: '12', label: 'days flowing' },
          { figure: '86', label: 'ayat by heart' },
        ]}
      />);
    expect(screen.getAllByTestId('stat-tile')).toHaveLength(2);
    expect(screen.getByText('12')).toBeTruthy();
    expect(screen.getByText('days flowing')).toBeTruthy();
    expect(screen.getByLabelText('86 ayat by heart')).toBeTruthy();
  });
});

describe('JourneyStones', () => {
  it('marks done, current and later stones, and labels wrap', async () => {
    const onPick = jest.fn();
    await render(<JourneyStones initial="Y" level="reads_slowly" onPick={onPick} />);
    const stone = (name: string) => screen.getByRole('button', { name });
    expect(stone('Starting out').props.accessibilityValue).toEqual({ text: 'done' });
    expect(stone('Learning letters').props.accessibilityValue).toEqual({ text: 'done' });
    expect(stone('Reading slowly').props.accessibilityValue).toEqual({ text: 'current stage' });
    expect(stone('Reading slowly').props.accessibilityState.selected).toBe(true);
    expect(stone('Memorizing').props.accessibilityValue).toEqual({ text: 'later' });
    for (const label of ['Starting out', 'Learning letters', 'Reading slowly', 'Reading fluently', 'Memorizing']) {
      const text = screen.getByText(label);
      expect(text.props.numberOfLines).toBe(2);
      expect(text.props.ellipsizeMode).toBeUndefined();
    }
    await fireEvent.press(stone('Memorizing'));
    expect(onPick).toHaveBeenCalledWith('memorizing');
    // The current stone is larger and carries the initial.
    const width = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style).width;
    expect(width('stone-reads_slowly')).toBeGreaterThan(width('stone-memorizing'));
  });

  it('never breaks a stage name inside a word: wider columns for longer words, a list when they cannot fit', async () => {
    const names = ['Starting out', 'Learning letters', 'Reading slowly', 'Reading fluently', 'Memorizing'];
    expect(stonesFitAcross(353, 1, names)).toBe(true);
    expect(stonesFitAcross(240, 1, names)).toBe(false);
    expect(stonesFitAcross(353, 1.4, names)).toBe(false);

    await render(<JourneyStones initial="Y" level="reads_slowly" onPick={jest.fn()} />);
    const layout = (width: number) =>
      fireEvent(screen.getByTestId('journey-stones'), 'layout', { nativeEvent: { layout: { width, height: 0, x: 0, y: 0 } } });
    const grow = (name: string) => StyleSheet.flatten(screen.getByRole('button', { name }).props.style);
    await layout(353);
    expect(StyleSheet.flatten(screen.getByTestId('journey-stones').props.style).flexDirection).toBe('row');
    expect(grow('Memorizing').flexGrow).toBe('Memorizing'.length);
    await layout(240);
    expect(StyleSheet.flatten(screen.getByTestId('journey-stones').props.style).flexDirection).toBeUndefined();
    expect(grow('Memorizing').flexDirection).toBe('row');
    expect(screen.getAllByRole('button')).toHaveLength(5);
  });
});

describe('SettingCard', () => {
  it('is a card at least 72 tall that opens its href', async () => {
    const href = { pathname: '/family/goal', params: { id: 'l2' } } as const;
    await render(<SettingCard label="Main goal" value="Memorize" href={href} />);
    const card = screen.getByRole('button', { name: 'Main goal: Memorize' });
    expect(StyleSheet.flatten(card.props.style).minHeight).toBe(72);
    await fireEvent.press(card);
    expect(router.push).toHaveBeenCalledWith(href);
  });
});

describe('HistoryDots', () => {
  it('history shows 14 drops oldest first with rest days distinct', async () => {
    const statuses: DailyPortionDay['status'][] = ['missed', 'grace', ...Array(11).fill('done'), 'missed'];
    const days = statuses.map((status, i) => ({ date: `2026-11-${String(i + 1).padStart(2, '0')}`, status }));
    await render(<HistoryDots days={days} current={1} longest={4} />);
    const drops = screen.getAllByTestId(/^drop-/);
    expect(drops).toHaveLength(14);
    // Today (the last day) is still open, not missed.
    expect(drops.map((d) => d.props.testID)).toEqual([
      'drop-missed',
      'drop-rest',
      ...Array(11).fill('drop-full'),
      'drop-open',
    ]);
    expect(screen.getByLabelText('11 of 14 days flowed, today still open')).toBeTruthy();
    expect(screen.getByText('1 day flowing · Longest: 4')).toBeTruthy();
  });
});
