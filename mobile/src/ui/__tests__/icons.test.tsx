import { I18nManager, Platform } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { Icon } from '../icons';
import { SfSymbol } from '../native/Symbol';

const FORWARD = 'M9 5l7 7-7 7';
const BACKWARD = 'M15 5l-7 7 7 7';
const drawn = () => JSON.stringify(screen.toJSON());

afterEach(() => jest.restoreAllMocks());

describe('chevron and back follow the interface direction', () => {
  it('left to right: chevron points right, back points left', async () => {
    jest.replaceProperty(I18nManager, 'isRTL', false);
    await render(<Icon name="chevron" color="#000000" />);
    expect(drawn()).toContain(FORWARD);
    await render(<Icon name="back" color="#000000" />);
    expect(drawn()).toContain(BACKWARD);
  });

  it('right to left: the two trade places', async () => {
    jest.replaceProperty(I18nManager, 'isRTL', true);
    await render(<Icon name="chevron" color="#000000" />);
    expect(drawn()).toContain(BACKWARD);
    expect(drawn()).not.toContain(FORWARD);
    await render(<Icon name="back" color="#000000" />);
    expect(drawn()).toContain(FORWARD);
  });

  it('a chevron turned to point up or down can opt out', async () => {
    jest.replaceProperty(I18nManager, 'isRTL', true);
    await render(<Icon name="chevron" mirror={false} color="#000000" />);
    expect(drawn()).toContain(FORWARD);
  });

  it('other icons are not touched', async () => {
    jest.replaceProperty(I18nManager, 'isRTL', false);
    await render(<Icon name="play" color="#000000" />);
    const ltr = drawn();
    jest.replaceProperty(I18nManager, 'isRTL', true);
    await render(<Icon name="play" color="#000000" />);
    expect(drawn()).toBe(ltr);
  });

  it('on iOS the SF symbols are the ones that mirror by themselves', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    await render(<SfSymbol name="chevron" color="#000000" />);
    expect(screen.getByTestId('symbol-chevron.forward')).toBeTruthy();
    await render(<SfSymbol name="back" color="#000000" />);
    expect(screen.getByTestId('symbol-chevron.backward')).toBeTruthy();
  });
});
