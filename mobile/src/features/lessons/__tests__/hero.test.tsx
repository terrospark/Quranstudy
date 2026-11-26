import { render, screen } from '@testing-library/react-native';
import { TodaysPracticeHero } from '../TodaysPracticeHero';
import { TodaysPracticeHeroSwift } from '../swift/TodaysPracticeHeroSwift';
import { usePracticeLessons } from '../usePracticeLessons';

jest.mock('../usePracticeLessons', () => ({ usePracticeLessons: jest.fn() }));

const lesson = { id: 'l1', title: 'Words of mercy', subtitle: 'Five common words', estimatedMinutes: 4 };
const state = (over: object) => ({ loading: false, nextLesson: lesson, dueCount: 0, allComplete: false, completedCount: 2, totalCount: 9, ...over });

describe.each([
  ['native', TodaysPracticeHero],
  ['SwiftUI', TodaysPracticeHeroSwift],
])("Today's practice card (%s)", (_name, Hero) => {
  it('speaks plainly when reviews are due', async () => {
    (usePracticeLessons as jest.Mock).mockReturnValue(state({ dueCount: 14 }));
    await render(<Hero />);
    expect(screen.getByText("Today's practice · about 2 min")).toBeTruthy();
    expect(screen.getByText('14 are due in all. We keep each session to 10.')).toBeTruthy();
    expect(screen.queryByText(/FSRS|TODAY'S PRACTICE/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Review 10 due' })).toBeTruthy();
  });

  it('offers the next lesson when nothing is due', async () => {
    (usePracticeLessons as jest.Mock).mockReturnValue(state({}));
    await render(<Hero />);
    expect(screen.getByText("Today's practice · 4 min")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Start lesson' })).toBeTruthy();
  });
});
