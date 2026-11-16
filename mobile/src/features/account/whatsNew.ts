/** Release notes shown under Settings → What's new, newest first. Plain sentences, no dates. */
export const WHATS_NEW: readonly { title: string; items: readonly string[] }[] = [
  {
    title: 'The native layer',
    items: [
      'The tab bar is the system’s: Liquid Glass on iOS 26, with the round Search button.',
      'While a surah plays, the mini player rides inside the bar.',
      'Segmented controls and icons are the system’s on iOS.',
      'On iPad the bar sits at the bottom, where it belongs.',
    ],
  },
  {
    title: 'New look: Sand',
    items: [
      'Warm cream and brown, with gold and teal accents, in light and dark.',
      'Four tabs: Today, Read, Practice and Settings, plus Search.',
      'Family now opens from Settings.',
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
