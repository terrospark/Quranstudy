/** Copy the product spec fixes. User-facing text never says "wird": it is the daily goal, and days flowing. */
export const copy = Object.freeze({
  dailyGoal: 'Daily goal',
  todaysGoal: "Today's goal",
  goalDone: "Today's goal is done",
  streakDays: (n: number) => (n === 1 ? '1 day flowing' : `${n} days flowing`),
  longest: (n: number) => `Longest: ${n}`,
  streamToGo: (n: number) => (n === 1 ? '1 ayah until your stream joins' : `${n} ayat until your stream joins`),
  streamJoined: 'Your stream joined the river',
  restDay: 'A rest day keeps your streak',
  noGoal: 'No daily goal yet',
  setGoal: 'Set a daily goal',
  setGoalWeb: 'Set up your daily goal in the Jariya web app for now',
  startStreak: 'Start your streak today',
  saveGoal: 'Save daily goal',
  saveGoalFailed: 'Could not save the daily goal.',
});
