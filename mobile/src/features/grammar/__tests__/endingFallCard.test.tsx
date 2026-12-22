import { fireEvent, render, screen } from '@testing-library/react-native';
import { copy } from '../../../copy';
import { EndingFall } from '../EndingFall';

describe('the ending-fall card', () => {
  it('starts on “the house” with the ending above the line', async () => {
    await render(<EndingFall />);
    expect(screen.getByText(copy.endingFallTitle)).toBeTruthy();
    expect(screen.getByTestId('ending-word').props.accessibilityLabel).toBe('الْبَيْتُ');
    expect(screen.getByTestId('ending-english').props.children).toBe('The house');
    expect(screen.getByTestId('ending-beads').props.accessibilityLabel).toMatch(/above/);
    expect(screen.getByText(copy.chapterNotQuran)).toBeTruthy();
  });

  it('drops the ending below the line when “in” comes first', async () => {
    await render(<EndingFall />);
    await fireEvent.press(screen.getByTestId('ending-before-fi'));
    expect(screen.getByTestId('ending-word').props.accessibilityLabel).toBe('الْبَيْتِ');
    expect(screen.getByTestId('ending-before-word').props.accessibilityLabel).toBe('فِي');
    expect(screen.getByTestId('ending-english').props.children).toBe('In the house');
    expect(screen.getByTestId('ending-beads').props.accessibilityLabel).toMatch(/below/);
    // The bead on the word itself has moved too.
    expect(screen.getByTestId('sign-i')).toBeTruthy();
    expect(screen.queryByTestId('sign-u')).toBeNull();
    expect(screen.getByTestId('ending-before-fi').props.accessibilityState).toMatchObject({ selected: true });
  });

  it('shows two marks for “a house”', async () => {
    await render(<EndingFall />);
    await fireEvent.press(screen.getByTestId('ending-known-false'));
    expect(screen.getByTestId('ending-word').props.accessibilityLabel).toBe('بَيْتٌ');
    expect(screen.getByTestId('ending-beads').props.accessibilityLabel).toMatch(/Two marks/);
  });
});
