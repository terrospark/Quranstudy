import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { AccessibleText } from '../AccessibleText';
import { AccessibleTextInput } from '../AccessibleTextInput';

const styleOf = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);

describe('AccessibleText', () => {
  it('draws an Inter family as the system font with its weight', async () => {
    await render(<AccessibleText testID="t" style={{ fontFamily: 'Inter-SemiBold', fontSize: 17 }}>Hi</AccessibleText>);
    expect(styleOf('t').fontFamily).toBeUndefined();
    expect(styleOf('t').fontWeight).toBe('600');
    expect(styleOf('t').fontSize).toBe(17);
  });

  it('leaves the reading serif alone', async () => {
    await render(<AccessibleText testID="t" style={{ fontFamily: 'CrimsonPro-Regular' }}>Hi</AccessibleText>);
    expect(styleOf('t').fontFamily).toBe('CrimsonPro-Regular');
    expect(styleOf('t').fontWeight).toBeUndefined();
  });

  it('keeps an explicit fontWeight the caller set', async () => {
    await render(<AccessibleText testID="t" style={{ fontFamily: 'Inter-Regular', fontWeight: '700' }}>Hi</AccessibleText>);
    expect(styleOf('t').fontWeight).toBe('700');
  });

  it('passes text with no family through untouched', async () => {
    const style = { fontSize: 12 };
    await render(<AccessibleText testID="t" style={style}>Hi</AccessibleText>);
    expect(screen.getByTestId('t').props.style).toBe(style);
  });
});

describe('AccessibleTextInput', () => {
  it('draws an Inter family as the system font with its weight', async () => {
    await render(<AccessibleTextInput testID="i" style={{ fontFamily: 'Inter-Medium' }} />);
    expect(styleOf('i').fontFamily).toBeUndefined();
    expect(styleOf('i').fontWeight).toBe('500');
  });
});

it('draws serif text the serif cannot draw in the system font', async () => {
  await render(<AccessibleText testID="t" style={{ fontFamily: 'CrimsonPro-Regular' }}>ɗaya</AccessibleText>);
  expect(styleOf('t').fontFamily).toBeUndefined();
  expect(styleOf('t').fontWeight).toBe('400');
});
it('checks every string piece of mixed children', async () => {
  await render(<AccessibleText testID="t" style={{ fontFamily: 'CrimsonPro-Regular' }}>{'Aya '}{3}{' ƙ'}</AccessibleText>);
  expect(styleOf('t').fontFamily).toBeUndefined();
});
