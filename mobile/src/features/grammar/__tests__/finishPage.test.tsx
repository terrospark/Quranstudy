import { render, screen } from '@testing-library/react-native';
import { copy } from '../../../copy';
import { FinishPage } from '../ChapterPages';

jest.mock('../speak', () => ({ speak: jest.fn(), stopSpeaking: jest.fn(), warm: jest.fn() }));

const show = (waypointId: string) =>
  render(<FinishPage waypointId={waypointId} done={false} onDone={jest.fn()} onBack={jest.fn()} />);

describe('the last page of a step', () => {
  it('shows the sentence and the course note on a step that builds the sentence', async () => {
    await show('b1-01');
    expect(screen.getByText(copy.chapterFinishTitle)).toBeTruthy();
    expect(screen.getByTestId('finish-english')).toBeTruthy();
    expect(screen.getByText(copy.routePracticeNote)).toBeTruthy();
  });

  it('promises no sentence and names no course on a Ground step', async () => {
    await show('g-01');
    expect(screen.getByText(copy.ladderStepEnd)).toBeTruthy();
    expect(screen.queryByText(copy.chapterFinishTitle)).toBeNull();
    expect(screen.queryByTestId('finish-english')).toBeNull();
    expect(screen.queryByText(copy.routePracticeNote)).toBeNull();
    expect(screen.getByTestId('chapter-mark-done')).toBeTruthy();
  });
});
