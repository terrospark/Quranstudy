type Unit = 'ayahs' | 'pages' | 'minutes';

const UNITS: Record<Unit, [string, string]> = {
  ayahs: ['ayah', 'ayat'],
  pages: ['page', 'pages'],
  minutes: ['minute', 'minutes'],
};
const unitLabel = (n: number, unit: Unit) => UNITS[unit][n === 1 ? 0 : 1];

/** Copy the product spec fixes. User-facing text never says "wird": it is the daily goal, and days flowing. */
export const copy = Object.freeze({
  search: 'Search',
  searchPlaceholder: 'Search the Qur’an',
  dailyGoal: 'Daily goal',
  todaysGoal: "Today's goal",
  goalDone: "Today's goal is done",
  streakDays: (n: number) => (n === 1 ? '1 day flowing' : `${n} days flowing`),
  longest: (n: number) => `Longest: ${n}`,
  streamToGo: (n: number, unit: Unit = 'ayahs') => `${n} ${unitLabel(n, unit)} until your stream joins`,
  unitLabel: (n: number, unit: Unit) => unitLabel(n, unit),
  flowedIntoRiver: (n: number, unit: Unit = 'ayahs') => `${n} ${unitLabel(n, unit)} added to the family flow`,
  allStreamsFlowed: (n: number) => `All ${n} streams have flowed tonight`,
  waitingFor: (names: string[]) =>
    names.length === 1
      ? `Waiting for ${names[0]}'s stream`
      : names.length === 2
        ? `Waiting for ${names[0]}'s and ${names[1]}'s streams`
        : `Waiting for ${names.length} streams`,
  ripples: (n: number) => `${n} ${n === 1 ? 'ripple' : 'ripples'} spreading on water, one for each ayah read`,
  readRange: (surah: string, from: number, to: number) =>
    from === to ? `${surah} ${from}` : `${surah} ${from} to ${to}`,
  sessionStep: (i: number, n: number, label: string) => `Step ${i} of ${n} · ${label}`,
  stepLabel: { read: 'Read', review: 'Review', root: 'Root of the day', reflect: 'Reflect' } as const,
  readCount: (done: number, total: number) => `Read ${done} of ${total}`,
  skip: 'Skip',
  nextStep: (label: string) => `Next: ${label}`,
  finish: 'Finish',
  startSession: "Start today's session",
  continueSession: (i: number, n: number) => `Continue session · step ${i} of ${n}`,
  sessionDoneToday: 'Session done ✓',
  sessionDone: 'Session complete',
  sessionDoneButton: 'Done',
  summaryRead: (n: number) => (n === 1 ? 'Read 1 ayah' : `Read ${n} ayat`),
  summaryStep: (label: string, state: 'done' | 'skipped') => `${label}: ${state}`,
  rootMeaning: (meaning: string[]) => `Root meaning: ${meaning.join(' · ')}`,
  thisWord: (form: string) => `This word: ${form}`,
  appearsTimes: (n: number, forms: number) =>
    `Appears ${n} ${n === 1 ? 'time' : 'times'} in ${forms} ${forms === 1 ? 'form' : 'forms'}`,
  rootCounts: (n: number, forms: number) =>
    `${n} ${n === 1 ? 'time' : 'times'} · ${forms} ${forms === 1 ? 'form' : 'forms'}`,
  countTimes: (n: number) => `${n} ${n === 1 ? 'time' : 'times'}`,
  ayahLoadFailed: "Couldn't load this ayah · Tap to retry",
  rootsUnavailable: "Roots aren't available yet",
  noRoot: "This word has no root (it's a particle or a name)",
  seeAll: 'See all',
  wordsAndRoots: 'Words and roots',
  rootOfTheDay: 'Root of the day',
  done: 'Done',
  keepReading: 'Keep reading',
  streamJoined: 'Your stream joined the family flow',
  joinedRiver: 'Joined the flow',
  riverHint: 'Your stream is the dotted one. Read to fill it in.',
  weekDrops: (done: number, days: number, open: boolean) =>
    `${done} of ${days} days flowed this week${open ? ', today still open' : ''}`,
  continueFrom: (surah: string, ayah: number | null) => (ayah ? `${surah}, from ayah ${ayah}` : surah),
  review: (n: number) => `Review ${n}`,
  continueReading: 'Continue reading',
  riverTitle: Object.freeze({
    afterFajr: "This morning's family flow",
    midday: "Today's family flow",
    maghrib: "Tonight's family flow",
    night: "Tonight's family flow",
  }),
  familyWeek: (n: number) => (n === 1 ? 'The family flowed 1 ayah this week' : `The family flowed ${n} ayat this week`),
  restDay: 'A rest day keeps your streak',
  noGoal: 'No daily goal yet',
  setGoal: 'Set a daily goal',
  setGoalWeb: 'Set up your daily goal in the Jariya web app for now',
  startStreak: 'Start your streak today',
  saveGoal: 'Save daily goal',
  /** Stat tile labels, under their figure: "12" over "days flowing". */
  daysFlowingLabel: (n: number) => (n === 1 ? 'day flowing' : 'days flowing'),
  byHeartLabel: (n: number) => (n === 1 ? 'ayah by heart' : 'ayat by heart'),
  ofTargetLabel: (target: string) => `of ${target}`,
  couldNotLoad: "Couldn't load",
  journeyHint: 'Tap a stone to change the stage',
  removeWarning: (name: string) => `This deletes ${name} and all of their progress. Type ${name} to confirm.`,
  historyDrops: (done: number, days: number, open: boolean) =>
    `${done} of ${days} days flowed${open ? ', today still open' : ''}`,
  restDays: 'Rest days',
  restDaysValue: '1 a week',
  savesAsYouGo: 'Changes save as you make them.',
  saveGoalFailed: 'Could not save the daily goal.',
  settingsAppearance: 'Appearance',
  settingsFamilyAccount: 'Family and account',
  settingsAbout: 'About',
  settingsDanger: 'Danger zone',
  settingsTheme: 'Theme',
  settingsMode: 'Mode',
  settingsReduceGlass: 'Reduce glass effects',
  settingsReduceGlassHint: 'Solid surfaces instead of frosted glass',
  playRange: 'Play',
  playThisAyah: 'This ayah',
  playFromAyah: 'From this ayah',
  playWholeSurah: 'Whole surah',
  repeatEachAyah: 'Repeat each ayah',
  repeatTheRange: 'Repeat the range',
  speed: 'Speed',
  /** A repeat count or speed: "3×", "1.25×". */
  times: (n: number) => `${n}×`,
  /** Beside the repeat ring: "2 of 3". */
  repeatOf: (rep: number, total: number) => `${rep} of ${total}`,
  repeatRingLabel: (ayah: number, rep: number, total: number) => `Ayah ${ayah}, repeat ${rep} of ${total}`,
  surahProgress: 'Surah progress',
});
