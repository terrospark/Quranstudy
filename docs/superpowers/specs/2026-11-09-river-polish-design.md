# Jariya stage 2.5: the River, polish and speed

Status: written for review · 2026-11-09 · branch `feat/river-polish` (built on `feat/expo-stage2`)

This builds on stages 1 and 2 (`2026-11-08-expo-rewrite-stage1-design.md` and `2026-11-09-expo-stage2-design.md`). Every rule from those specs still applies:
- Expo Go only;
- the design tokens;
- contrast of 4.5:1 for text and 3:1 for UI;
- no spinners;
- Quran text never animates, blurs or glows;
- every screen has a retry card;
- Reduce Motion is respected.

The approved concept is the "Jariya River Concept" canvas: https://claude.ai/artifact/TJ4WMx3hUsULyRYFV9xKrK

## 1. Why

The user approved the river concept. *Jariya* means "flowing", so every ayah read adds water, each family member is a stream, and the streams join into one family river.

They also asked for three things:
- drop "daily portion" in favour of streaks;
- polish the app to the best possible standard;
- make it faster and smoother.

## 2. Decisions

| Topic | Decision |
|---|---|
| Daily Portion | The daily goal stays, but the word "daily portion" disappears from the app. It becomes "daily goal", and the streak counts days the goal was met. Server routes and fields keep their names; this is UI only. |
| Scope now | River Today, session-complete moment, child profile, Settings restyle, reader and player polish, the known rough edges, and a measured performance pass. |
| Later (stage 3) | Recordings and parent listening, voice notes, the three-lantern memorization plan, "keep slipping", and word meanings under each word. |

## 3. Words

| Old | New |
|---|---|
| Daily Portion, daily portion | Daily goal |
| "Daily Portion done" | "Your stream joined the river" |
| N-day streak | "N days flowing", with "Longest: N" where it fits |
| Grace day | Rest day: kept, but explained as "a rest day keeps your streak" |

All copy changes are in one place, `src/copy.ts`, so tests import strings rather than repeating them.

## 4. Today: the family river (`app/(tabs)/today.tsx`)

**Layout, top to bottom**
- The header shows the time-of-day line ("After Isha · Monday", using the existing `dayBand`) and the title "Tonight's river". The title follows the time of day: "This morning's river", "Today's river", "Tonight's river". The profile button sits on the right.
- **River:** one stream per learner on the account, from `/v1/me`, merging into one river.
  - A stream's fill shows today's progress against that learner's goal, from `useDailyPortion(learnerId)` for each learner.
  - A full stream is solid. A stream not yet started is dotted.
  - Each stream has a label button: name and "4 of 10 ayat".
  - The active learner's stream is outlined and labelled "You · Name".
  - Tapping a label makes that learner active, with `haptics.select`, using the same rules as the Family tab: it stops the player.
- **Your stream card:**
  - a ring showing today's progress;
  - "N ayat until your stream joins", or "Your stream joined the river" when done;
  - where to continue (last reader position);
  - a primary "Continue reading" button, plus "Review N" when something is due.
- **Week line:** "The family flowed N ayat this week", with seven water drops for the active learner's last 7 days: full for done, outlined for rest days, dashed for today if open.
- The memorize summary and reflection cards from stage 1 stay below, restyled to match.

**Geometry**
- `riverLayout(count: number, width: number)` lives in `src/features/river/layout.ts`.
- It is a pure function returning stream paths, label anchors and the merge point, for 1–6 learners.
- With more than 6 learners, the first 5 get streams and the rest are grouped as "+N".
- Unit-tested: no label overlaps, and every stream ends at the merge point.

**Motion**
- One slow flow animation along the river: a dash offset on the merged river, driven by a single shared Reanimated clock.
- It runs only when motion is allowed and the tab is focused.
- When the active learner's stream fills, it animates from dotted to solid once, with `haptics.success`. Under Reduce Motion, it just switches.

**Colours**
- Streams use the theme accent.
- The second learner gets a cool companion colour per theme, defined as tokens `stream2` and `stream3`, which must meet 3:1 against `bg`.
- No new hard-coded colours.

## 5. Session complete (`app/done.tsx`, full screen)

**Shown**
- When the active learner's daily goal flips to met, after `useMarkDone`, or when reading crosses the goal.
- Once per learner per day; the date is stored with `useCelebration`.
- This replaces the stage 1 inline celebration.

**Content**
- A drop falls into water, and one ripple ring spreads per ayah read today, up to 10.
- "N ayat flowed into the family river", and below it what was read: "Al-Mulk 1 to 10, in 14 minutes" when known.
- A streak card: "N days flowing", "Longest: N", and this week as seven dots.
- A family line:
  - "All N streams have flowed tonight" when everyone is done;
  - otherwise "Waiting for Maryam's stream";
  - nothing for a single-learner account.
- Buttons: "Done" returns to where the person was; "Keep reading" goes back to the reader.

**Motion**
- The ripples animate once on the UI thread.
- Under Reduce Motion, the final frame shows at once.
- `haptics.success` fires on arrival.

## 6. Child profile (`app/family/[id].tsx`, rebuilt)

**Header**
- Back sits above the title (already in place).
- An avatar circle with the initial, ringed in the accent.
- The name and "9 years old · Reading slowly". Age comes from the age band label; the exact age isn't stored.
- An edit button that opens a name sheet.

**Stats row:** three tiles: "N days flowing", "N ayat by heart", and "N% of [target]". The last tile is hidden without a target.

**Journey**
- The path stages are drawn as stepping stones across a river.
- Done stones are filled, with a check. The current stone is larger and shows the avatar initial. Later stones are dashed.
- Tapping a stone keeps the confirmation "Move [name] to [stage]?". Labels sit under the stones and wrap rather than truncate.

**Cards**
- A 2×2 grid of tap-to-change cards: Main goal, Daily goal, Memorization target, and Rest days (shows "1 a week", read-only now).
- Each opens a formSheet that saves the moment a value changes:
  - `haptics.select`;
  - optimistic, with rollback and an inline error on failure.
- There are no Save buttons.
- The existing goal, daily-goal and target logic and validation are reused.

**Below the cards**
- The 14-day history dots, restyled as water drops.
- At the bottom, "Remove [name]" as a quiet text button, with the same typed-name confirmation in a sheet.

The page still serves the adult's own profile, without Remove.

## 7. Settings restyle

**Grouped rows**
- Each row has a leading icon (inline stroke SVG), a label, an optional hint and a trailing chevron or control. Minimum row height is 52 pt, with hairline separators.

**Groups**
- **Appearance:** Theme, Mode, Reduce glass effects.
- **Family and account:** Profiles, Download my data, Withdraw parental consent.
- **About:** Privacy policy, About & credits.
- **Delete my account:** its own group, in error colour.
- **Sign out:** a single outlined button.

**Disabled destructive buttons:** an outline with `muted` text instead of 40% opacity, so they never look "removed".

## 8. Reader and player polish

**Player progress**
- The reader pill and the mini player get a thin progress line: ayah index over ayah count, animated on the UI thread.

**Playback sheet**
- New quick choices, each a chip row:
  - range: "This ayah", "From this ayah", "Whole surah";
  - repeat each ayah: 1, 2, 3 or 5;
  - repeat the range: 1, 2 or 3;
  - speed: 0.75, 1, 1.25 or 1.5. Use `expo-audio` `setPlaybackRate`; if the rate isn't supported in Expo Go, hide the speed row.
- Settings persist per learner.

**Player engine**
- `src/audio/player.ts` gains `repeatAyah` and `repeatRange`, and a range of first and last ayah index.
- Advancing follows those settings.
- The state machine is pure and unit-tested.

**Repeat ring**
- When repeat is above 1, the playing ayah's number badge shows a ring filling with "2 of 3".
- The ring animates; the Quran text never does.

**Continue follows the recitation**
- While a chapter plays after the reader has closed, the saved "Continue" position follows `verseKey`.
- This fixes the stage 2 rough edge.

## 9. Other rough edges

- The Today header name shows a retry when `/v1/me` fails, instead of shimmering forever.
- The surah picker in the target sheet uses a bottom sheet list that scrolls on its own, instead of a nested ScrollView.

## 10. Performance and smoothness

Measure first, change, then measure again. Device checks use a production JS bundle in Expo Go (`npx expo start --no-dev --minify`), because dev mode alone makes everything feel slower. The README gains this note.

1. **Glass**
   - Blur is only for floating chrome: tab bar, mini player, collapsed header, reader pill bar and sheets.
   - Cards inside scroll views use a solid pre-blended surface (`j.surface`) with the same edge, radius and shadow, which looks almost identical.
   - `Glass` gets `kind: 'chrome' | 'card'`, with `card` as the default.
2. **Scroll on the UI thread**
   - `LargeTitle` collapse and the tab-bar tuck are driven by `useAnimatedScrollHandler` and shared values.
   - React state changes only when the collapsed threshold is crossed, not on every scroll event.
3. **Lists**
   - The reader verse list and the Read surah list move to `@shopify/flash-list` v2 (bundled with Expo Go).
   - `VerseTile` stays memoized.
   - The word highlight re-renders only the playing tile: the current word index lives in a store selector keyed by verse key.
4. **React Compiler**
   - Enable `experiments.reactCompiler` (with `babel-plugin-react-compiler`) for automatic memoization.
   - Keep it only if the full test suite, lint and the iOS export stay green.
5. **Queries**
   - Content queries (`chapters`, verses) use `staleTime: Infinity`.
   - `/me`, dailyPortion, hifz summary and due use 60 s.
   - Refetch on focus only for Today and Memorize.
6. **Startup**
   - The intro shows only on a cold start, for at most 900 ms, and is skipped when Reduce Motion is on.
   - Fonts keep loading in parallel with the session restore.
7. **Animations**
   - Everything runs on the UI thread through Reanimated: river flow, ripples, progress lines, twinkle.
   - No `setInterval` or JS-driven animation remains; a check during review uses grep.

**Budgets, checked on the iPhone with the production bundle**
- Scrolling Today, Read, the reader and Memorize looks smooth at 60 fps.
- Opening the reader for Al-Baqarah shows text within 1 s on a warm cache.
- No visible hitch when the word highlight moves.

The automated proxy: a jest test asserts that `LargeTitle` scrolling triggers no React re-render until the threshold.

## 11. Testing

**Unit tests**
- `riverLayout` (1–6 learners, overflow to "+N", no overlaps).
- Copy has no "daily portion" left in user-facing strings (a test that scans `src/copy.ts` and the screens' rendered text).
- The player repeat and range state machine.
- When the celebration shows (once a day per learner).
- Stream fill fraction.

**Component and route tests**
- Today renders a stream per learner, and tapping a label switches the learner and stops the player.
- The goal crossing opens `/done` once.
- `/done` shows ripple count, streak and family line, and both buttons navigate.
- Child profile cards open sheets that save on change, with rollback on error.
- Journey stone confirmation.
- Settings rows and groups, and the disabled destructive style.
- The playback sheet sets repeats.
- The repeat ring shows "2 of 3".
- The progress line in the mini player.
- `Glass` card kind renders without blur.
- `LargeTitle` re-render proxy.

**Server:** no changes. Run the existing suite to confirm.

**On device:** the user checks the river, the session-complete moment, the child profile, Settings, and reader repeat in Expo Go with the production bundle, in both themes and both modes.

## 12. Out of scope

- Recordings, voice notes and parent listening.
- The three-lantern plan, "keep slipping", and word meanings.
- Tab tints per section.
- Background audio.
- Widgets.
- Deployment.
