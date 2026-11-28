import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { AccessibleText } from '../AccessibleText';
import { AccessibleTextInput } from '../AccessibleTextInput';
import { currentLanguage } from '../../i18n/store';

jest.mock('../../i18n/store', () => ({ currentLanguage: jest.fn(() => 'ha') }));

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

describe('AccessibleText in English', () => {
  beforeEach(() => (currentLanguage as jest.Mock).mockReturnValue('en'));
  afterEach(() => (currentLanguage as jest.Mock).mockReturnValue('ha'));

  it('draws UI text in Instrument Sans, with the face carrying the weight', async () => {
    await render(<AccessibleText testID="t" style={{ fontFamily: 'Inter-SemiBold', fontSize: 17 }}>Read</AccessibleText>);
    expect(styleOf('t').fontFamily).toBe('InstrumentSans-SemiBold');
    expect(styleOf('t').fontWeight).toBeUndefined();
  });

  it("turns the caller's weight into the matching face", async () => {
    await render(<AccessibleText testID="t" style={{ fontFamily: 'Inter-Regular', fontWeight: '700' }}>Read</AccessibleText>);
    expect(styleOf('t').fontFamily).toBe('InstrumentSans-Bold');
    expect(styleOf('t').fontWeight).toBeUndefined();
  });

  it('draws headings in Bricolage Grotesque', async () => {
    await render(<AccessibleText testID="t" style={{ fontFamily: 'Fraunces-SemiBold' }}>Today</AccessibleText>);
    expect(styleOf('t').fontFamily).toBe('BricolageGrotesque-Bold');
  });

  it('keeps a name the faces cannot draw in the system font', async () => {
    await render(<AccessibleText testID="t" style={{ fontFamily: 'Inter-Regular' }}>Ɗahiru</AccessibleText>);
    expect(styleOf('t').fontFamily).toBeUndefined();
    expect(styleOf('t').fontWeight).toBe('400');
  });

  it('gives inputs the same face', async () => {
    await render(<AccessibleTextInput testID="i" style={{ fontFamily: 'Inter-Medium' }} />);
    expect(styleOf('i').fontFamily).toBe('InstrumentSans-Medium');
  });
});
