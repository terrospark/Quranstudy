import { PortionPage } from '../../src/features/portion/PortionPage';

/** The family area's route to the same page as `/portion` (`?id=` picks the Learner), so every existing link works. */
export default function DailyGoalSheet() {
  return <PortionPage />;
}
