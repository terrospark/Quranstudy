import { fireEvent, render, screen } from '@testing-library/react-native';
import { StoryPage } from '../StoryPage';
import { storyOf } from '../story';

describe('StoryPage', () => {
  it('shows the Arabic first and the meaning after a tap', async () => {
    await render(<StoryPage waypointId="b1-03" />);
    const [first] = storyOf('b1-03')!;
    expect(screen.getByTestId('story-line-0')).toHaveTextContent(first.ar);
    expect(screen.queryByText(first.en)).toBeNull();
    await fireEvent.press(screen.getByTestId('story-show-0'));
    expect(screen.getByText(first.en)).toBeTruthy();
    expect(screen.queryByTestId('story-meaning-1')).toBeNull();
  });

  it('opens and folds the lines that came before', async () => {
    await render(<StoryPage waypointId="b1-03" />);
    expect(screen.queryByTestId('story-before')).toBeNull();
    await fireEvent.press(screen.getByTestId('story-so-far'));
    expect(screen.getByTestId('story-line-before-0')).toHaveTextContent(storyOf('b1-01')![0].ar);
    expect(screen.getByTestId('story-line-before-3')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('story-so-far'));
    expect(screen.queryByTestId('story-before')).toBeNull();
  });

  it('offers nothing earlier on the first rung', async () => {
    await render(<StoryPage waypointId="b1-01" />);
    expect(screen.queryByTestId('story-so-far')).toBeNull();
  });
});
