import { Platform } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { SfSymbol, SF } from '../Symbol';
import { ICON_NAMES, type IconName } from '../../icons';

const originalOS = Platform.OS;
function setOS(os: 'ios' | 'android') {
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
}
afterEach(() => {
  Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOS, writable: true });
});

describe('SfSymbol', () => {
  it('renders the SF Symbol on iOS with the token colour', async () => {
    setOS('ios');
    await render(<SfSymbol name="gear" color="#48380F" />);
    const symbol = screen.getByTestId('symbol-gearshape');
    expect(symbol.props.tintColor).toBe('#48380F');
    expect(symbol.props.size).toBe(22);
  });

  it('renders the SVG icon on Android', async () => {
    setOS('android');
    await render(<SfSymbol name="gear" color="#48380F" />);
    expect(screen.queryByTestId(/^symbol-/)).toBeNull();
    expect(JSON.stringify(screen.toJSON())).toContain('RNSVGSvgView');
  });

  it('renders the SVG icon for a name with no SF mapping', async () => {
    setOS('ios');
    await render(<SfSymbol name={'none' as IconName} color="#48380F" />);
    expect(screen.queryByTestId(/^symbol-/)).toBeNull();
    expect(JSON.stringify(screen.toJSON())).toContain('RNSVGSvgView');
  });

  it("every IconName except 'none' has an SF name", () => {
    for (const name of ICON_NAMES.filter((n) => (n as string) !== 'none')) {
      expect(typeof SF[name]).toBe('string');
      expect(SF[name]).not.toBe('');
    }
  });
});

describe('module exports', () => {
  it('does not export a name that shadows the global Symbol (the React Compiler emits Symbol.for)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    expect(Object.keys(require('../Symbol'))).not.toContain('Symbol');
  });
});
