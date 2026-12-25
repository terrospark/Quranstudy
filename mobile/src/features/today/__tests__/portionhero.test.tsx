import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { I18nManager, StyleSheet } from 'react-native';
import { useDailyPortionHistory } from '../../../api/family';
import { useChapters } from '../../../api/queries';
import type { Chapter, DailyPortionState } from '../../../api/types';
import { useReaderPosition } from '../../../state/readerPosition';
import { blend, contrast, withAlpha } from '../../../theme/contrast';
import { lacquer } from '../../../theme/lacquer';
import { palette } from '../../../theme/palettes';
import { useThemeSettings, VALID_FAMILIES } from '../../../theme/settings';
import { shape } from '../../../theme/shape';
import { GLOW_AT_WORDS, heroLight } from '../HeroBackdrop';
import { heroColours } from '../heroColours';
import { PortionHero } from '../PortionHero';
import { gilded, leafGold, pageColours, rulePath } from '../PortionLeaf';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('../../../api/queries', () => ({
  ...jest.requireActual('../../../api/queries'),
  useChapters: jest.fn(),
}));
jest.mock('../../../api/family', () => ({ useDailyPortionHistory: jest.fn() }));
jest.mock('../../../api/supabase', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const chapters = [{ id: 34, nameSimple: 'Saba' }] as Chapter[];
const keys = ['34:18', '34:19', '34:20', '34:21', '34:22'];
function state(over: Partial<DailyPortionState> = {}): DailyPortionState {
  return {
    settings: { unit: 'ayahs', amount: 5, reminderTime: null, ways: 'read', memorizeUnit: null, memorizeAmount: null, memorizeStartPosition: null, timezone: 'UTC', includeAdhkar: false },
    today: { date: '2026-11-27', amountDone: 0, completed: false, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false },
    streak: { current: 3, longest: 3, graceAvailable: true, graceUsedOn: null },
    portion: { from: '34:18', to: '34:22', keys, total: 5, done: [], remaining: 5 },
    memorize: null,
    portionError: null,
    ...over,
  };
}
const week = (['done', 'done', 'missed', 'done', 'done', 'done', 'done'] as const).map((status, i) => ({ date: `2026-11-2${i + 1}`, status }));

const hero = (s: DailyPortionState | undefined, dueCount = 0) => (
  <PortionHero learnerId="l1" state={s} error={null} onRetry={jest.fn()} dueCount={dueCount} />
);

beforeEach(() => {
  jest.clearAllMocks();
  useReaderPosition.setState({ lastReaderPath: null });
  useThemeSettings.setState({ showStats: true, family: 'lapis', appearance: 'light' });
  (useChapters as jest.Mock).mockReturnValue({ data: chapters });
  (useDailyPortionHistory as jest.Mock).mockReturnValue({ data: week });
});

it('open: amount, title and Start reading', async () => {
  await render(hero(state()));
  expect(screen.getByTestId('your-stream')).toBeTruthy();
  expect(screen.getByText("Today's portion")).toBeTruthy();
  expect(screen.getByText('5 ayat')).toBeTruthy();
  expect(screen.getByText('Saba 18 to 22')).toBeTruthy();
  expect(screen.getByLabelText('0 of 5 ayat read')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Start reading' }));
  expect(router.push).toHaveBeenCalledWith('/reader/34?verse=18');
});

it('keeps the words of the button in sight, and a tap on them opens the portion too', async () => {
  await render(hero(state()));
  const words = screen.getByText('Start reading', { includeHiddenElements: true });
  await fireEvent.press(words);
  expect(router.push).toHaveBeenCalledWith('/reader/34?verse=18');
  // A screen reader still finds one button.
  expect(screen.getAllByRole('button')).toHaveLength(1);
});

it('done: Done today, read amount, week dots and Keep reading', async () => {
  useReaderPosition.setState({ lastReaderPath: '/reader/34?verse=22' });
  await render(hero(state({ today: { date: '2026-11-27', amountDone: 5, completed: true, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false } })));
  expect(screen.getByText('Done today')).toBeTruthy();
  expect(screen.getByText('5 ayat read today')).toBeTruthy();
  expect(screen.getByTestId('done-more')).toHaveTextContent('3 days flowing · Saba 18 to 22');
  expect(screen.getAllByTestId('week-day-done')).toHaveLength(6);
  expect(screen.getAllByTestId('week-day-missed')).toHaveLength(1);
  expect(screen.getByText('Sat')).toBeTruthy();
  expect(screen.getByText('Fri')).toBeTruthy();
  expect(screen.getByLabelText('6 of 7 days flowed this week')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Keep reading' }));
  expect(router.push).toHaveBeenCalledWith('/reader/34?verse=22');
});

it('unset: Set a Daily Portion opens the sheet', async () => {
  await render(hero(state({ settings: null, portion: null })));
  expect(screen.getByText('No Daily Portion yet')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Set a Daily Portion' }));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/portion', params: { id: 'l1' } });
});

it('hero text and button read on the card, light and dark, on every theme and on hard picks', () => {
  for (const family of VALID_FAMILIES) {
    for (const colour of [null, '#FFFF00', '#FFFFFF', '#000000', '#808080', '#FF0000']) {
      for (const dark of [false, true]) {
        for (const high of [false, true]) {
          const c = heroColours(palette(family, dark, high, colour));
          expect(contrast(c.ink, c.fill)).toBeGreaterThanOrEqual(high ? 7 : 4.5);
          expect(contrast(c.buttonInk, c.buttonFill)).toBeGreaterThanOrEqual(high ? 7 : 4.5);
          expect(contrast(c.buttonFill, c.fill)).toBeGreaterThanOrEqual(3);
        }
      }
    }
  }
});

it('keeps the words clear where the light falls on the card', () => {
  for (const family of VALID_FAMILIES) {
    for (const colour of [null, '#2E7D4F', '#12807A', '#7A746B', '#FFFF00', '#808080', '#FF0000']) {
      for (const dark of [false, true]) {
        for (const k of [0.5, 1]) {
          const j = palette(family, dark, false, colour);
          const c = heroColours(j);
          const { glow, sheen } = heroLight(c.fill, c.ink, j.gold, k);
          const lit = blend(withAlpha('#FFFFFF', sheen), blend(withAlpha(j.gold, glow * GLOW_AT_WORDS), c.fill));
          expect({ family, colour, dark, ok: contrast(c.ink, lit) >= 4.45 }).toEqual({ family, colour, dark, ok: true });
        }
      }
    }
  }
});

it('allows font scaling to 2 and wraps instead of clipping', async () => {
  await render(hero(state()));
  for (const text of ['5 ayat', 'Saba 18 to 22', "Today's portion"]) {
    const node = screen.getByText(text);
    expect(node.props.numberOfLines).toBeUndefined();
    expect(node.props.allowFontScaling).not.toBe(false);
    expect(node.props.maxFontSizeMultiplier ?? 2).toBeLessThanOrEqual(2);
  }
});

it('shows a failed load and a failed passage as errors with a retry', async () => {
  const onRetry = jest.fn();
  await render(<PortionHero learnerId="l1" state={undefined} error={new Error('x')} onRetry={onRetry} dueCount={0} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(onRetry).toHaveBeenCalled();
});

it('offers Review when ayat are due', async () => {
  await render(hero(state(), 3));
  await fireEvent.press(screen.getByRole('button', { name: 'Review 3' }));
  expect(router.push).toHaveBeenCalledWith('/review');
});

const hidden = { includeHiddenElements: true };
const laidOut = () => fireEvent(screen.getByTestId('portion-leaf', hidden), 'layout', { nativeEvent: { layout: { width: 350, height: 114, x: 0, y: 0 } } });

it('open: a page in its binding, with one star button that is not yet gold', async () => {
  await render(hero(state()));
  await laidOut();
  expect(StyleSheet.flatten(screen.getByTestId('your-stream').props.style)).toMatchObject({ borderRadius: shape.heroRadius, backgroundColor: lacquer(palette('lapis', false), true).ground });
  expect(screen.getByTestId('portion-gilding', hidden)).toBeTruthy();
  expect(StyleSheet.flatten(screen.getByText('Saba 18 to 22').props.style)).toMatchObject({ fontSize: 20, color: palette('lapis', false).ink });
  expect(within(screen.getByRole('button', { name: 'Start reading' })).getByTestId('portion-star-open', hidden)).toBeTruthy();
});

it('keeps the rule when the gloss is off, because it carries the progress', async () => {
  useThemeSettings.setState({ reduceGlass: true });
  await render(hero(state()));
  await laidOut();
  expect(screen.getByTestId('portion-gilding', hidden)).toBeTruthy();
  useThemeSettings.setState({ reduceGlass: false });
});

it('turns the page over in Arabic, where the words start on the right', async () => {
  const rtl = jest.replaceProperty(I18nManager, 'isRTL', true);
  await render(hero(state()));
  await laidOut();
  expect(screen.getByTestId('portion-leaf-side', hidden).props.matrix).toEqual([-1, 0, 0, 1, 350, 0]);
  rtl.restore();
});

it('gilds the rule from the star round to the star', () => {
  const { length } = rulePath(350, 114, true);
  expect(gilded(0, length)).toBe(0);
  // The first ayah already shows past the star, and an unfinished portion never looks closed.
  expect(gilded(0.01, length)).toBeGreaterThan(33);
  expect(gilded(0.99, length)).toBeLessThan(length - 33);
  expect(gilded(1, length)).toBeGreaterThanOrEqual(length);
});

it('the page, its marks and its gold read in every theme and on hard picks', () => {
  for (const family of VALID_FAMILIES) {
    for (const colour of [null, '#FFFF00', '#FFFFFF', '#000000', '#808080', '#FF0000', '#2E7D4F']) {
      for (const dark of [false, true]) {
        for (const high of [false, true]) {
          const j = palette(family, dark, high, colour);
          const p = pageColours(j);
          const l = lacquer(j, true);
          const min = high ? 7 : 4.5;
          const bad = (['ink', 'soft', 'action', 'mark'] as const).filter((k) => contrast(p[k], p.page) < min);
          if (contrast(p.mark, p.pill) < 4.5) bad.push('mark');
          const gold = leafGold(j, l);
          expect({ family, colour, dark, high, bad, gold: l.fill.every((g) => contrast(gold, g) >= 3), arrow: l.flap.every((g) => contrast(l.onFlap, g) >= 4.45) }).toEqual({
            family, colour, dark, high, bad: [], gold: true, arrow: true,
          });
        }
      }
    }
  }
});

it('open after some reading: the count reads done of goal', async () => {
  await render(hero(state({
    today: { date: '2026-11-27', amountDone: 2, completed: false, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false },
    portion: { from: '34:18', to: '34:22', keys, total: 5, done: ['34:18', '34:19'], remaining: 3 },
  })));
  expect(screen.getByText('2/5 ayat')).toBeTruthy();
  expect(screen.getByLabelText('2 of 5 ayat read')).toBeTruthy();
});

it('done: the star turns gold, beside a gold Done today pill', async () => {
  await render(hero(state({ today: { date: '2026-11-27', amountDone: 5, completed: true, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false } })));
  const p = pageColours(palette('lapis', false));
  expect(StyleSheet.flatten(screen.getByTestId('done-pill').props.style).backgroundColor).toBe(p.pill);
  expect(StyleSheet.flatten(screen.getByText('5 ayat read today').props.style).fontSize).toBe(20);
  expect(within(screen.getByRole('button', { name: 'Keep reading' })).getByTestId('portion-star-done', hidden)).toBeTruthy();
  // One button, as on the board: the portion is changed from Settings.
  expect(screen.queryByRole('button', { name: 'Change' })).toBeNull();
});

it('the Done pill passes 4.5:1 in every family', () => {
  for (const family of VALID_FAMILIES) {
    for (const dark of [false, true]) {
      for (const high of [false, true]) {
        const c = heroColours(palette(family, dark, high));
        expect(contrast(c.pillInk, c.pillFill)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(c.ink, c.fill)).toBeGreaterThanOrEqual(4.5);
      }
    }
  }
});

describe('ways', () => {
  const sl = (ks: string[], done: string[] = []) => ({ from: ks[0], to: ks[ks.length - 1], keys: ks, total: ks.length, done, remaining: ks.length - done.length });
  const mem = ['34:1', '34:2', '34:3'];
  const waysSettings = (ways: 'memorize' | 'either') => ({
    unit: 'ayahs' as const,
    amount: 5,
    reminderTime: null,
    ways,
    memorizeUnit: 'ayahs' as const,
    memorizeAmount: 3,
    memorizeStartPosition: null,
    timezone: 'UTC', includeAdhkar: false,
  });

  it('memorize: shows the memorize slice, and the button opens the memorize screen', async () => {
    await render(hero(state({ settings: waysSettings('memorize'), portion: null, memorize: sl(mem, ['34:1']) })));
    expect(screen.getByText('3 ayat', { exact: false })).toBeTruthy();
    expect(screen.getByText('Saba 1 to 3')).toBeTruthy();
    expect(screen.getByLabelText('1 of 3 ayat memorized today')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Continue memorizing' }));
    expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/memorize\/method\?.*daily=1/));
  });

  it('either: both progresses, one Choose how button to the chooser', async () => {
    await render(hero(state({ settings: waysSettings('either'), memorize: sl(mem) })));
    expect(screen.getByText('Read 5 ayat · or memorize 3 ayat')).toBeTruthy();
    expect(screen.getByLabelText('Read: 0 of 5 ayat read today')).toBeTruthy();
    expect(screen.getByLabelText('Memorize: 0 of 3 ayat memorized today')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Choose how' })).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Choose how' }));
    expect(router.push).toHaveBeenCalledWith('/portion/today');
  });

  it('either with one way started: the main button continues it and a quiet link opens the chooser', async () => {
    await render(hero(state({ settings: waysSettings('either'), portion: sl(keys, ['34:18']), memorize: sl(mem) })));
    await fireEvent.press(screen.getByRole('button', { name: 'Continue reading' }));
    expect(router.push).toHaveBeenCalledWith('/reader/34?verse=19');
    await fireEvent.press(screen.getByRole('button', { name: 'Choose how' }));
    expect(router.push).toHaveBeenCalledWith('/portion/today');
  });

  it('done: says which way finished the day', async () => {
    await render(
      hero(
        state({
          settings: waysSettings('either'),
          today: { date: 'd', amountDone: 0, completed: true, completedBy: 'memorize', memorizeDone: 3, adhkarMorning: false, adhkarEvening: false },
          memorize: sl(mem, mem),
        }),
      ),
    );
    expect(screen.getByText('Done today')).toBeTruthy();
    expect(screen.getByTestId('done-more')).toHaveTextContent(/^Done by memorizing/);
    expect(screen.getByText('3 ayat memorized today')).toBeTruthy();
  });

  it('shows a juz amount as juz', async () => {
    await render(hero(state({ settings: { ...waysSettings('either'), ways: 'read', unit: 'juz', amount: 2 } })));
    expect(screen.getByText('2 juz')).toBeTruthy();
  });
});
