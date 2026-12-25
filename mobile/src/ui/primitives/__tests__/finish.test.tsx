import { render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { useDecorStrength, useGlassOn } from '../../a11y';
import { SwiftCard } from '../../swift/SwiftCard';
import { Card } from '../Card';
import { GlossyCards } from '../finish';

jest.mock('../../a11y', () => ({
  ...jest.requireActual('../../a11y'),
  useGlassOn: jest.fn(),
  useDecorStrength: jest.fn(),
}));

const glass = useGlassOn as jest.Mock;
const decor = useDecorStrength as jest.Mock;
const hidden = { includeHiddenElements: true };

type Mod = { $type: string; params: unknown[] };
const fillOf = (id: string) =>
  (screen.getByTestId(id).props.modifiers as Mod[]).find((m) => m.$type === 'background')?.params[0];

beforeEach(() => {
  glass.mockReturnValue(true);
  decor.mockReturnValue(1);
});

const cards = (
  <>
    <Card testID="rn"><Text>words</Text></Card>
    <SwiftCard testID="swift"><Text>words</Text></SwiftCard>
    <SwiftCard testID="tinted" tint="#123456"><Text>words</Text></SwiftCard>
  </>
);

test('cards are flat with no finish around them', async () => {
  await render(cards);
  expect(screen.queryByTestId('card-finish', hidden)).toBeNull();
  expect(typeof fillOf('swift')).toBe('string');
});

test('cards are glossy inside a finish, and a tinted card keeps its tint', async () => {
  await render(<GlossyCards>{cards}</GlossyCards>);
  expect(screen.getByTestId('card-finish', hidden).props.pointerEvents).toBe('none');
  expect(fillOf('swift')).toMatchObject({ type: 'linearGradient' });
  expect(fillOf('tinted')).toBe('#123456');
});

test.each([['glass is reduced', false, 1], ['decoration is off', true, 0]])('cards go flat when %s', async (_name, on, strength) => {
  glass.mockReturnValue(on);
  decor.mockReturnValue(strength);
  await render(<GlossyCards>{cards}</GlossyCards>);
  expect(screen.queryByTestId('card-finish', hidden)).toBeNull();
  expect(typeof fillOf('swift')).toBe('string');
});

test('a glossy card has one edge, not a border and a rim', async () => {
  await render(<GlossyCards mild><Card testID="rn"><Text>words</Text></Card></GlossyCards>);
  expect(StyleSheet.flatten(screen.getByTestId('rn').props.style).borderWidth).toBe(0);
});

test("a card's own colour and border win over the gloss", async () => {
  await render(
    <GlossyCards mild>
      <Card testID="own" style={{ backgroundColor: '#123456', borderColor: '#654321', borderWidth: 1 }}><Text>words</Text></Card>
    </GlossyCards>,
  );
  expect(StyleSheet.flatten(screen.getByTestId('own').props.style)).toMatchObject({ backgroundColor: '#123456', borderColor: '#654321', borderWidth: 1 });
  expect(screen.queryByTestId('card-finish', hidden)).toBeNull();
});

test('the gloss covers a padded card to its edges', async () => {
  await render(<GlossyCards mild><Card style={{ padding: 16 }}><Text>words</Text></Card></GlossyCards>);
  // A width or height of 100% here would leave the padding out, and the gloss would stop short of the card.
  const style = StyleSheet.flatten(screen.getByTestId('card-finish', hidden).props.style);
  expect(style).toMatchObject({ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 });
  expect(style.width).toBeUndefined();
  expect(style.height).toBeUndefined();
});
