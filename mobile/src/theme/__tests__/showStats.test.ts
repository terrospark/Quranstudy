import { useThemeSettings } from '../settings';

it('shows streaks and stats unless the Learner turns them off', () => {
  expect(useThemeSettings.getState().showStats).toBe(true);
  useThemeSettings.getState().setShowStats(false);
  expect(useThemeSettings.getState().showStats).toBe(false);
  useThemeSettings.getState().setShowStats(true);
});
