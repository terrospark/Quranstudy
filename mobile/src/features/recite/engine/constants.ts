// Tracker constants, tuned against the recorded streams in __fixtures__ (see the task-4 report).
// Each "Why" gives the reason for the value.

/** A symbol is used once it is this far behind a window's end (the model no longer revises it).
 * Why: 200–300 keep every fixture green, 150 fails 8 cases. Was 300 (the brief's value); on an
 * iPhone 11 Pro Max a word lit ~0.92 s after its end at 300, so the lowest passing value is used. */
export const STABLE_LAG_MS = 200;

/** A gap at least this long between two heard symbols is a pause (stop/start forms, strays).
 * Why: 300–400 all pass the fixtures; 500+ is too slow to give amber in the unit-test timings. */
export const PAUSE_MS = 350;

/**
 * Silence (audio time) before a word after which the page ties a knot in the thread: the learner stopped
 * to remember it. Why: a breath between ayat is about 1 s; a search for the next word is longer.
 * Tune on device.
 */
export const KNOT_MS = 2500;

/** A word cut off by silence is "half said" (never amber, never said) while this close to a form's beginning.
 * Why: 0.2–0.35 all pass; 0.25 is the brief's match ratio, kept for a cut-off word. */
export const MATCH_MAX_RATIO = 0.25;

/**
 * Symbols of the next word (or of speech after the passage) that decide a word with no pause after it.
 * Why: the lowest that keeps every fixture green (0–3 all pass; 0 would mean no right context at
 * all). Was max(2, half the next word). Word end (its last symbol) → highlight on a synthetic
 * 60 ms/symbol stream (first 300 words of surah 2, 250 ms hops), mid-phrase: half the next word
 * p50 660 / p90 820 ms; 2 → p50 550 / p90 640 ms; 1 → p50 490 / p90 580 ms. The floor is STABLE_LAG_MS + the 250 ms hop (≈ p90 525 ms even at zero
 * context), so p90 ≤ 500 ms is out of reach without a shorter lag.
 */
export const NEXT_WORD_CONTEXT = 1;

/**
 * A clean whole word (edit share ≤ MATCH_MAX_RATIO) with nothing heard after it for this long is
 * decided without waiting for a full pause (before, the end of a phrase waited PAUSE_MS of silence).
 * Why: the lowest that keeps every fixture green: 0–150 change noise_10db (its garbled stretch
 * gets credited differently), 200–300 pass. Words before a pause: p50 780 / p90 870 ms → p50 590 /
 * p90 720 ms; all words p90 700 → 590 ms.
 */
export const WORD_END_MS = 200;

/** How many words after the current one can be recognised as "skipped ahead to".
 * Why: the brief's value; a memoriser who skips more than three words is lost, not skipping. */
export const SKIP_LOOKAHEAD = 3;

/** How many words said ahead are credited once the skipped word is said.
 * Why: the brief's value, the same reach as SKIP_LOOKAHEAD. */
export const AHEAD_CREDIT = 3;

/** How far back a restart (ibtida) is recognised.
 * Why: the brief's value; a restart goes a few words back, and 12 covers that with room to spare
 * (it does not reach the start of a long ayah: 2:255 has 50 words). */
export const IBTIDA_BACK = 12;

/** Successive pushes that must reach the same mistake before amber shows.
 * Why: the brief's value; one push alone may be a word still being said. */
export const RETRY_CONFIRM_EVENTS = 2;

/** Wrong tries at one word after which the reciter says it (the word is shown and its recording plays).
 * A try is a wrong attempt begun at least PAUSE_MS after the previous one ended: one long stumble is one try.
 * Why: the user's choice; gentle for new memorisation. The learner still says the word after hearing it. */
export const CORRECT_AFTER_TRIES = 3;

/**
 * Symbols whose repeats are collapsed to one on both sides before matching (approved rule R11):
 * the long-vowel/madd symbols and the short vowels.
 * Why: runs → 1 (not max 2), because the stable stream keeps anywhere from 1 to 5 of a madd's
 * repeats, so any count above one is noise to the matcher.
 */
export const COLLAPSED_SYMBOLS = 'اۦۥَُِ';

/** An aligned word counts as said up to this edit-distance share of its form; above it, amber.
 * Why: 0.5–0.6 pass; 0.4 turns garbled onsets after a silence (ratio ~0.43) amber in
 * fatiha_husary and waqf_mid_ayah, failing 10 tests. */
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
