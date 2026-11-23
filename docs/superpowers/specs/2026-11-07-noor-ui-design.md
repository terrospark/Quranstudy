# Noor UI: design spec (sub-project A)

Status: draft for review · 2026-11-07
Source: "Jariya — Noor UI" mockups (8 frames: Today, Reader · ayah focus, Word by word,
Quran sky, Vocabulary review, Daily Portion Lock, Child mode, Noor tokens).

## 1. Intent

**What the foundation asked for:** use the Noor design for Jariya.

**Agreed scope for this round (sub-project A):** apply Noor to every existing screen, switch
to the new navigation, and add the Today home, the Quran sky memorization view and the new
child-mode home. Behaviour and data rules from `docs/PLAN.md` stay in force (Quran content only
from Quran Foundation, 7-day cache, no Quran text modified, minimal data, no tracking).

**Success looks like:**
- Every screen matches the Noor tokens and mockups closely enough that a side-by-side
  screenshot at phone size reads as the same app.
- A learner can open Today, see today's passage, read it in the reader, tap each ayah done,
  and see the day complete and the streak update.
- Memorization progress is visible as the Quran sky.
- A child profile lands on the new child home and can only leave through the parent gate.
- All existing behaviour tests still pass (updated for the new navigation), plus new tests.

**Deferred to later specs (not in this round):**
- B1 Words: vocabulary deck (Again/Hard/Good/Easy), "words you know cover N%", the Today
  "Words due" card, the Words tab, "Add to my words".
- B2 Word anatomy: word parts, root family, occurrence counts ("See all 63"). Blocked on a
  permitted data source: the Quran Foundation Content API v4 operations we found
  (via the official SDK catalog) expose no morphology or root data.
- B3 Daily Portion Lock (iOS Screen Time, Android usage access), still out of scope.
- B4 Letter tracing in child mode, and in-reader search.

## 2. Decisions

| Topic | Decision |
|---|---|
| Implementation approach | Noor token layer in the Flutter theme + a small component kit; restyle existing screens in place; build new screens from the kit |
| Theme | Dark only. Time-of-day tint on Today. "Light mode" in Noor means reduced effects, not a light colour scheme |
| Navigation | Floating bar with 4 tabs: Today · Read · Memorize · Family. Words tab arrives with B1 |
| Account items | Profiles, Settings, Support Jariya, Privacy policy, About & credits open from the profile button (account sheet) |
| Reflection of the day | Foundation-curated list of ayah references in server content; text and translation fetched from Quran Foundation |
| Daily Portion progress | Saved reading position per learner + a "done" tap per ayah in the reader |
| Fonts | Bundled, SIL OFL: Sora, Inter, Noto Kufi Arabic (from the `@expo-google-fonts/*` npm packages, TTF + licence) and the existing Amiri Quran. No runtime font downloads |

## 3. Foundations

### 3.1 Tokens (`app/lib/core/noor/tokens.dart`)

Colours:

| Token | Value | Use |
|---|---|---|
| charcoal | #121212 | app background |
| surface | #1C1C1C | cards, sheets |
| line | #2A2A2A | hairlines, outlines |
| white | #F2F2F2 | the one next action; primary text |
| sky | #8AB4F8 | learning and progress |
| silver | #D4D4D4 | secondary text |
| grey | #A3A3A3 | tertiary text, captions |
| glass | white 5% fill + white ~8% 1 px line | glass cards |

Time-of-day tints (top gradient of Today only), by device-clock band (an approximation, not
prayer times): after Fajr 04:00–10:59 blue, midday 11:00–15:59 warm grey, Maghrib 16:00–19:59
amber, night 20:00–03:59 indigo. Exact tint colours are chosen in implementation and checked
against the mockup.

Radii: 14, 16, 20, 24, 32. Spacing: 4 px grid. Motion: highlights fade in over ~600 ms;
Daily Portion-ring-style "breathing" only where the mockup shows it; Quran text never animates, blurs or
glows.

These build one dark `ThemeData` (Material 3) plus a `NoorTheme` `ThemeExtension` for values
Material can't hold (glass, glow, tints, effects flag).

### 3.2 Typography

| Role | Font | Size |
|---|---|---|
| Headings | Sora 600 | 18–36 px |
| Body, labels, buttons | Inter 400–600 | 11–16 px; translations 15 px |
| Quran text only | Amiri Quran | 24–30 px, line height 2.1, user-adjustable |
| Arabic UI (letters, roots, ayah numbers, menus) | Noto Kufi Arabic | as needed |

Section labels ("TODAY'S DAILY_PORTION") are Inter, small, uppercase, letter-spaced.

### 3.3 Effects switch

`effectsEnabledProvider` decides whether blur and glow render:
- off when the platform reports reduced motion / disable animations;
- off on low-end devices, detected by a short frame-time sample after start-up (if the 90th
  percentile frame time over the first ~60 frames exceeds 20 ms, effects switch off for the
  session and the choice is remembered);
- reduced motion also limits transitions to fades.

### 3.4 Accessibility

- Touch targets ≥ 44 px; 56–74 px in child mode.
- Text contrast ≥ 4.5:1 for every foreground/background pair used (enforced by a unit test over
  the token pairs).
- Semantic labels on custom widgets (ring, pattern, stars, sky).

### 3.5 Component kit (`app/lib/core/noor/widgets/`)

| Widget | Purpose |
|---|---|
| `NoorCard` | glass card, radius 20–24, 1 px line, optional glow |
| `NoorButton` | `primary` (white fill, dark text), `secondary` (outline), `progress` (sky fill) |
| `NoorChip` | pill chip, selected state |
| `SectionLabel` | small uppercase label |
| `ProgressRing` | circular progress with centre label ("2/7") |
| `StreakPattern` | geometric mark (concentric rings + rotated squares); one ring per streak day up to a cap, drawn with `CustomPainter` |
| `PillBar` | floating rounded toolbar with a raised centre action (reader) |
| `NoorNavBar` | floating rounded bottom navigation |

Each kit widget gets a golden test.

## 4. Navigation and screens

### 4.1 Shell

Floating `NoorNavBar`: Today · Read · Memorize · Family. Start screen: Today for learners with a
profile; Read for "Just read for now" users. The profile button (top right on Today, Read lists
and Family) opens the **account sheet**: Profiles, Settings, Support Jariya, Privacy policy,
About & credits. Onboarding keeps its steps and logic and is restyled.

### 4.2 Today (new)

Top: tinted gradient, band label ("AFTER FAJR"), "Assalamu alaikum", profile button. Cards, each
loading and failing independently:

1. **Daily Portion card**: `ProgressRing` (done/total), "TODAY'S DAILY_PORTION", passage title (e.g.
   "Al-Fātiḥah 1:1–7"; spans shown as "Al-Fātiḥah 1:5 – Al-Baqarah 2:3"), "N ayat left · about
   M minutes", primary button "Continue reading" (opens the reader at the first undone ayah).
   When complete: "Today's daily portion is done" and a secondary "Read more" button. Minutes-based dailyPortions
   show the count and the existing log buttons. No daily portion set: a card inviting the user to set one.
2. **Streak card**: `StreakPattern`, "N-day streak", "One grace day left" or "Grace day used,
   keep going". Copy stays gentle.
3. **Memorize card**: "MEMORIZE", memorized/total ayahs in the learner's current juz (the juz of
   their most recently updated ayah, else 30), "N to revise". Opens Memorize.
4. **Reflection of the day**: "REFLECTION OF THE DAY", Arabic (Amiri, right-aligned), the user's
   chosen translation in quotes, "Surah name ayah · translator".
5. **Learn to read card**: only for learners whose level is `cannot_read` or
   `learning_letters`; opens the lessons.

### 4.3 Read

- Surah/juz lists restyled.
- **Reader, ayah focus layout:** top bar with star count chip, Arabic surah name, Mushaf toggle,
  close. Each ayah: words in a right-to-left grid, each word's meaning under it (Inter, grey);
  ayah-end marker in a ringed circle (Noto Kufi numerals); translation underneath; the playing
  ayah gets a soft highlight band (fade 600 ms). Ayahs in today's daily portion show a quiet
  "done" check button.
- **PillBar:** Mushaf view · play/pause (raised centre) · memorization status (bookmark icon) ·
  reading settings. Search is not shown until B4.
- **Word sheet:** "WORD n · AYAH c:v", meaning (Sora), transliteration (italic), Arabic word
  (Amiri, large), "Hear it" button, footer "Word data from Quran Foundation". Word parts, root
  family, "Add to my words" and "See all" are not shown (B1/B2).
- Mushaf page view restyled (same layout logic).
- Audio controls (repeat, loop, speed) move into a sheet opened by long-press or a small menu on
  the play button; the mini audio bar is replaced by the PillBar state.

### 4.4 Memorize

- Title "Your Quran sky", subtitle "Each star is a surah. Memorized surahs glow."
- Summary chips: Memorized (surahs fully memorized), Learning (surahs with any ayah learning or
  memorized but not complete), Revise today (due ayahs).
- **Sky:** `CustomPainter`; 114 stars placed on concentric rings in surah order (outer ring
  starts at surah 1). Memorized: white with glow (glow only when effects are on). Learning: sky
  blue. Not started: small grey dots. Tap a star (44 px hit area) to select; selected star gets a
  halo.
- **Selected card:** status label ("MEMORIZED · REVISE TODAY" etc.), surah name, "Surah n · last
  revised N days ago" when known, primary button "Revise" (if due) or "Open".
- **Filter row:** chips "Juz 30 · 23/37", "Juz 29", "List view". Juz chips highlight that juz's
  stars; List view opens today's surah list/grid, restyled.
- **Revise flow:** the existing review cards (recite from memory, reveal, "I struggled" / "I
  remembered"), restyled.

### 4.5 Family

- Card per learner: nickname, kind, stars, current streak; tap to switch profile (parent gate
  when leaving a child-mode profile, as today).
- "Add a child" (parent gate, consent flow as today).
- "Learn to read" entry.
- Signed-out users see a "Create a family account" card.

### 4.6 Child mode

- Top row: star chip ("36 stars"), "Grown-ups" button (parent gate → Profiles).
- **Letter of the day:** the first unfinished item in the lesson catalog for this child; large
  letter tile (Noto Kufi), name (Sora), "Sounds like…" hint (from the catalog's
  transliteration), listen button (audio slot; disabled "coming soon" if null), trace button
  showing "Tracing coming soon" (B4). Tapping the tile opens that lesson.
- **Letter path:** horizontal row of letters; completed lessons' letters solid white, the next one
  glowing with a sky edge, later ones faint.
- **Listen and repeat:** card with a short surah (rotates daily through the existing kid surah
  list), large play button, dots showing repetitions completed (3 plays per session).
- No tab bar, settings, links, social or chat, as today.

### 4.7 Other screens

Profiles, add learner, consent panel, settings, Support Jariya, privacy, credits, daily portion setup,
lessons, practice and results are restyled with the kit; their content and logic are unchanged.

## 5. Data and server changes

### 5.1 Reading position and per-ayah done

Migration (new file; RLS policies follow the existing learner-scoped pattern):
- `daily_portion_settings.position text` (verse key, default from `start_position` or `'1:1'`).
- `daily_portion_ayah_done (learner_id uuid, local_date date, verse_key text, primary key (learner_id,
  local_date, verse_key))`, RLS like the other learner tables.

Portion computation (pure function, server):
- **ayahs:** the N ayahs starting at `position`, continuing into following surahs; after 114:6
  it wraps to 1:1. Verse counts per surah come from Quran Foundation `/chapters` through the
  existing cached client.
- **pages:** all ayahs on the N Mushaf pages starting at the page of `position`, from
  `/verses/by_page/{page}` through the cached client.
- **minutes:** no portion; current behaviour.

Routes:
- `GET /v1/learners/:id/daily-portion` adds `portion: { from, to, total, done: [verse_key], remaining }`
  (null for minutes or no settings).
- `POST /v1/learners/:id/daily-portion/done { verse_key, date }`: idempotent insert; 400 if the key is not
  in today's portion; sets `daily_portion_days.amount_done` to the done count (ayahs) or completed pages
  (pages); when every ayah in the portion is done, marks the day completed, recomputes the streak
  (existing logic), awards streak badges, and moves `position` to the ayah after `to`. Returns
  the same shape as GET.
- The portion for a day is fixed from the position at the start of that day; an unfinished
  portion is offered again the next day.
- If Quran Foundation is unreachable, daily portion GET still returns settings, today and streak, with
  `portion: null` and `portion_error: "content_unavailable"`; done returns 503.

### 5.2 Reflection of the day

- `server/content/reflections.json`: `{ version, placeholder, entries: [{ from: "73:4", to?:
  "73:4" }] }`, validated at start-up (valid keys, `to` ≥ `from` in the same surah, max 5 ayahs).
  Seeded with a few placeholder references for the foundation to replace.
- `GET /v1/reflection?date=YYYY-MM-DD` (public): entry index = days since 2026-01-01 mod length;
  returns `{ from, to }` only. The app fetches Arabic and translation via `/v1/content/verses/:key`.

### 5.3 No new endpoints needed

- Quran sky: existing hifz summary + chapters (verse counts) + due list. "Last revised" uses a new
  `last_reviewed_at` field added to the existing per-chapter hifz response (already stored).
- Family cards: existing `/v1/me`, `/learners/:id/lessons`, `/learners/:id/daily-portion`.
- Child home: lesson catalog + lesson progress.

### 5.4 App data

- `DailyPortionState` gains `portion`; `DailyPortionController.markDone(verseKey)` with optimistic update and
  rollback.
- `reflectionProvider` (reference → verse with translation).
- `skyProvider` (per-surah status derived from summary + chapters).
- `timeOfDayProvider` (band from the injected clock).
- Reading-time estimate: remaining words ÷ 40 per minute, rounded up, minimum 1.

## 6. Errors and empty states

- All async views use the restyled `AsyncView` (message + "Try again"); the retry policy stays.
- Today cards fail independently; the reflection card hides on error; others show "Try again".
- No account / "just read": personal cards replaced by one "Create a profile" card.
- Content unavailable: reader error state; never placeholder Quran text.

## 7. Testing

Server (test-first):
- portion maths: within a surah, across surah boundary, wrap after 114, pages unit, minutes unit;
- done route: idempotent, rejects keys outside portion, completion advances position and
  completes the day, streak/badges still awarded, other users get 404;
- reflections: selection by date, file validation;
- migration RLS covered by the SQL test suite (new table included in the "RLS on every table"
  check automatically).

App:
- unit: time-of-day band, streak pattern ring count, effects switch decisions, time estimate,
  sky status per surah, letter-path state, contrast of token pairs;
- widget: Today cards incl. independent failure, done-tap flow completing the day, Quran sky
  tap → card, Family cards, child home (letter of the day, path, parent gate), account sheet;
- golden: each kit widget;
- the existing behaviour tests updated for 4-tab navigation and passing.

Visual check: rebuild the web copy after each screen; screenshot at 390×844 next to the mockup.

## 8. Rollout order (same branch, small commits, tests green at each step)

1. Server: migration, portion logic, done route, reflections.
2. App: tokens, fonts, theme, effects switch, kit + goldens.
3. Shell: navigation, account sheet, Today.
4. Reader: ayah focus layout, PillBar, word sheet, done taps.
5. Memorize: Quran sky.
6. Family and child home.
7. Remaining screens restyled; docs (PLAN "Noor" section, deferred items B1–B4).
