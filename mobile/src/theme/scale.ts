/**
 * The app's sizes: one list each for type, spacing and corner radius. A screen picks from these
 * rather than choosing a number, so two screens cannot drift apart. `eslint-rules/design-scale.js`
 * holds the same lists and rejects any other literal in the folders it covers.
 *
 * Type sizes follow the iOS text styles, so React Native text matches its SwiftUI twin.
 */
export const size = Object.freeze({
  caption: 12,
  footnote: 13,
  subhead: 15,
  body: 17,
  heading: 20,
  title2: 22,
  title: 28,
  largeTitle: 34,
});

const pair = (fontSize: number, lineHeight: number) => Object.freeze({ fontSize, lineHeight });

/** A size with its line height, for text that can wrap. One-line labels can take `size` alone. */
export const text = Object.freeze({
  caption: pair(size.caption, 16),
  footnote: pair(size.footnote, 18),
  subhead: pair(size.subhead, 20),
  body: pair(size.body, 22),
  heading: pair(size.heading, 25),
  title2: pair(size.title2, 28),
  title: pair(size.title, 34),
  largeTitle: pair(size.largeTitle, 41),
});

/** Padding, margins and gaps. Related things sit closer together than unrelated ones: pick a smaller step inside a group than between groups. */
export const space = Object.freeze({
  hair: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  /** The screen's side margin on a phone. */
  xl: 20,
  xxl: 24,
  section: 32,
  block: 48,
  page: 64,
});

/** Corner radius. `pill` rounds any height fully, so a circle or capsule never needs its own number. */
export const radius = Object.freeze({
  small: 8,
  control: 14,
  card: 24,
  pill: 999,
});
