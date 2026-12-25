import { render, screen } from '@testing-library/react-native';
import { processColor, StyleSheet } from 'react-native';
import { LeafFrame } from '../Headband';
import { BeadString, PageBeads } from '../ornament';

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
    expect(screen.getByTestId('adhkar-page-bead-now', HIDDEN).props.stroke).toEqual(expect.objectContaining({ payload: processColor(mockJariya.goldText) }));
  });

  it('while the decoration stays gold', async () => {
    await render(<LeafFrame />);
    const frame = screen.toJSON();
    expect(JSON.stringify(frame)).toContain(mockJariya.gold);
    expect(JSON.stringify(frame)).not.toContain(mockJariya.goldText);
  });
});
