// Tracker constants, tuned against the recorded streams in __fixtures__ (see the task-4 report).
// Each "Why" gives the reason for the value.

/** A symbol is used once it is this far behind a window's end (the model no longer revises it).
 * Why: the brief's value; with it the fixtures' symbols never change after they are taken. */
export const STABLE_LAG_MS = 300;

/** A gap at least this long between two heard symbols is a pause (stop/start forms, strays).
 * Why: 300–400 all pass the fixtures; 500+ is too slow to give amber in the unit-test timings. */
export const PAUSE_MS = 350;

/** A word cut off by silence is "half said" (never amber, never said) while this close to a form's beginning.
 * Why: 0.2–0.35 all pass; 0.25 is the brief's match ratio, kept for a cut-off word. */
export const MATCH_MAX_RATIO = 0.25;

/** How many words after the current one can be recognised as "skipped ahead to".
 * Why: the brief's value; a memoriser who skips more than three words is lost, not skipping. */
export const SKIP_LOOKAHEAD = 3;

/** How many words said ahead are credited once the skipped word is said.
 * Why: the brief's value, the same reach as SKIP_LOOKAHEAD. */
export const AHEAD_CREDIT = 3;

/** How far back a restart (ibtida) is recognised.
 * Why: the brief's value; a restart from the start of a long ayah still lands. */
export const IBTIDA_BACK = 12;

/** Successive pushes that must reach the same mistake before amber shows.
 * Why: the brief's value; one push alone may be a word still being said. */
export const RETRY_CONFIRM_EVENTS = 2;

/**
 * Symbols whose repeats are collapsed to one on both sides before matching (approved rule R11):
 * the long-vowel/madd symbols and the short vowels.
 * Why: runs → 1 (not max 2), because the stable stream keeps anywhere from 1 to 5 of a madd's
 * repeats, so any count above one is noise to the matcher.
 */
export const COLLAPSED_SYMBOLS = 'اۦۥَُِ';

/** An aligned word counts as said up to this edit-distance share of its form; above it, amber.
 * Why: 0.5–0.6 pass; 0.4 turns Husary's and Alafasy's garbled onsets (ratio ~0.43) amber. */
export const GARBLE_MAX_RATIO = 0.5;

/** Leaving a word out costs this share of its length in the alignment.
 * Why: 0.3–0.75 pass; at 1.0 a garbled word is preferred to a real skip (skip unit test fails). */
export const SKIP_COST_RATIO = 0.5;

/** Cost of a stray run (at most JUNK_MAX symbols) between two pauses.
 * Why: 1–1.5 pass; 0.5 lets Husary's split word (هُ | وم) be thrown away as strays. */
export const JUNK_COST = 1;
/** Why: a dropped madd splits off at most the final consonant plus a vowel (`م`, `ن`, `َم`). */
export const JUNK_MAX = 2;

/** Cost of beginning again from an earlier word rather than at the cursor.
 * Why: 1–3 pass; at 0 any heard word could be a restart, and 18 tests fail. */
export const IBTIDA_COST = 1;
