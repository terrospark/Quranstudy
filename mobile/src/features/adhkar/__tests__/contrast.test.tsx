import { render, screen } from '@testing-library/react-native';
import { processColor, StyleSheet } from 'react-native';
import { BeadCounter } from '../BeadCounter';
import { BeadString, LeafCorners, PageBeads } from '../ornament';

// Two colours that cannot be mistaken for each other: state must be drawn in goldText, ornament in gold.
const mockJariya = { gold: '#aa0001', goldText: '#00bb02', bg: '#ffffff', card: '#fefefe', outline: '#cccccc', ringTrack: '#dddddd', ink: '#111111', goldFaint: '#eeeeee' };
jest.mock('../../../theme/theme', () => ({ useJariya: () => mockJariya }));
jest.mock('../../../ui/a11y', () => ({ useA11y: () => ({ reduceMotion: true, reduceTransparency: false }) }));

const HIDDEN = { includeHiddenElements: true };
const fillOf = (testID: string) => StyleSheet.flatten(screen.getAllByTestId(testID, HIDDEN)[0]!.props.style);

describe('state-bearing gold uses the text-grade gold', () => {
  it('the filled beads of the string and its page beads', async () => {
    await render(<BeadString total={3} done={2} />);
    expect(fillOf('adhkar-bead-on')).toMatchObject({ backgroundColor: mockJariya.goldText, borderColor: mockJariya.goldText });
  });

  it('the filled and the current page bead', async () => {
    await render(<PageBeads done={[true, false, false]} index={1} />);
    expect(fillOf('adhkar-page-bead-on')).toMatchObject({ backgroundColor: mockJariya.goldText });
    expect(fillOf('adhkar-page-bead-now').borderColor).toBe(mockJariya.goldText);
  });

  it('the counter ring: its leading bead and every filled bead', async () => {
    await render(<BeadCounter steps={[3]} taps={2} onTap={() => undefined} />);
    const on = screen.getAllByTestId('bead-on', HIDDEN);
    expect(on).toHaveLength(2);
    for (const b of on) expect(b.props).toMatchObject({ fill: { payload: processColor(mockJariya.goldText) }, stroke: { payload: processColor(mockJariya.goldText) } });
    expect(screen.getAllByTestId('bead', HIDDEN)[0]!.props).toMatchObject({ fill: { payload: processColor(mockJariya.bg) } });
  });

  it('while the decoration stays gold', async () => {
    await render(<LeafCorners />);
    const corners = screen.toJSON();
    expect(JSON.stringify(corners)).toContain(mockJariya.gold);
    expect(JSON.stringify(corners)).not.toContain(mockJariya.goldText);
  });
});
