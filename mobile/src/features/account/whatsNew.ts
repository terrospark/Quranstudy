/** Release notes shown under Settings → What's new, newest first. Plain sentences, no dates. */
export const WHATS_NEW: readonly { title: string; items: readonly string[] }[] = [
  {
    title: 'At home on your phone',
    items: [
      'On iPhone the tab bar, buttons and icons now match the rest of your phone.',
      'While a surah plays, a small player sits in the tab bar.',
      'Search has its own round button beside the tabs.',
      'On iPad the tab bar sits at the bottom.',
    ],
  },
  {
    title: 'New look: Sand',
    items: [
      'Warm cream and brown, with gold and teal accents, in light and dark.',
      'Four tabs: Today, Read, Learn and Memorize, plus Search.',
      'Settings opens from the button at the top of Today, and Family is inside Settings.',
      'New fonts for titles, the interface and reading text.',
    ],
  },
  {
    title: 'Daily session',
    items: [
      'One button on Today walks you through reading, review, the root of the day and a reflection.',
      'Every step has a quiet Skip; leave any time and pick up where you stopped.',
      'Each family member has their own session.',
    ],
  },
  {
    title: 'Root words',
    items: [
      'Tap a word in the reader to see its root, its meaning and how often the root appears.',
      'A root page lists every place the root appears, grouped by form.',
      'Root of the day on Today, picked from the surah you were last reading.',
    ],
  },
];
