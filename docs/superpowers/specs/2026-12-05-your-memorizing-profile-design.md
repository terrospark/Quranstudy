# Your memorizing: hifz profile (design)

Date: 2026-12-05 · Branch: `feat/memorize-mosaic` · Approved mockup:
`.superpowers/brainstorm/475165-1796450884/content/your-memorizing-v3.html`

## Goal

Replace the "Your memorizing" page (`MemorizeWorkspaceNative`, rendered by both
`mobile/app/memorize/index.tsx` and `mobile/app/hifz.tsx`; the Memorize tab links to `/hifz`) with a profile-style tracker in the same sky frame as the
Memorize tab, My weekday plan and Test yourself. It follows the learner's theme and accent in
light and dark. No streak counts, no percentages, nothing taken away once earned.

## Sections (top to bottom)

1. **Header**: back, "Hifz profile" eyebrow, edit (opens the existing profile edit).
2. **Avatar**: learner initial in an accent disc, wrapped in a 30-segment ring (one per
   juz, gold for memorized ayat, accent for learning). Seal under it: "N of 30 juz".
   Name, "Memorizing since <Hijri month year> · <n> months", and an earned title
   (e.g. *Ḥāfiẓ of Juz ʿAmma*), or no title until one is earned.
3. **Stat row**: Ayat · Surahs · Juz (complete) · Days (days with practice, all time).
   The mockup's "Hours practised" is dropped: no timing exists for memorizing.
4. **Your mushaf**: 30 spines in two rows of 15; gold fill = memorized share of the juz,
   accent = learning. Tap a spine → caption names the juz and its state; a second tap opens
   the juz's surahs.
5. **Milestones**: horizontal seals. Earned ones show the Hijri month they were earned; the
   next one is dashed with what's left; later ones are dim.
6. **This month**: the current Hijri month as a Sa–Fr calendar of numbered days. Fill:
   none / a little (1–9 ayat practised) / a full session (10+). Today ringed in the accent.
   Caption: "<n> days with practice". Glow only in dark themes.
7. **Strength**: memorized surahs in three bands with a 37-cell-style meter scaled to the
   count: Firm (every memorized ayah in box ≥ 4 and not overdue), Steady, Needs revising
   (any memorized ayah with `next_review_on` before today). Names of the needs-revising
   surahs as chips (max 6). No "last test" footer: Test yourself results are not stored
   (they only move review boxes via `reviewResultFor`), so the mockup's line is dropped.
8. **Your target**: the existing target as a winding path from the start month to the target,
   with "You" and one named waypoint; "Change" opens `/memorize/plan`. Without a target, the
   existing set-target card in the sky style.
9. **Your surahs**: segmented Learning / Memorized / Fading. Rows: freshness moon (full when
   revised today, thinning over 14 days), number + name, ayat and "revised n days ago",
   Arabic name. Tap → `/memorize/surah/<n>`. Fading tab ends with "Revise these now"
   (starts the existing due review).

## Data

Identity (name, `createdAt`) comes from the existing learner record; there is no avatar
image in the app, so the avatar is the name's initial. Juz sizes for the ring and shelf use
`JUZ_SIZES` in `mobile/src/features/progress/quranIndex.ts`; the server uses `verseCounts()`
with `juzOf` for complete-juz milestones.

Existing, reused: `GET /learners/:id/hifz/summary` (per-chapter and per-juz counts,
`last_reviewed_at`), `GET /learners/:id/hifz/target`, `ayah_progress` (`status`, `box`,
`next_review_on`, `memorized_at`, `last_reviewed_at`), `badges`.

New:
- Table `hifz_days (learner_id, day date, ayat int, primary key (learner_id, day))`, RLS like
  `ayah_progress`. `POST /hifz` (status changes) and `POST /hifz/:verse/review` add to the
  learner's local day, counting only ayat whose status or box actually changed (the status
  POST has no replay guard, so a resent request must not double-count). Backfilled once from `memorized_at` / `last_reviewed_at` dates.
- `GET /learners/:id/hifz/profile?date=` returns `since` (earliest `memorized_at`, else
  earliest `updated_at` of a learning ayah; approximate for ayat from before
  `memorized_at` existed), `days_total`, `month` (the days of
  the current Hijri month with ayat counts; the client supplies Hijri boundaries as
  Gregorian `from`/`to`), `strength` (per memorized chapter: firm | steady | revise), and
  `milestones` (key, earned_at or progress) computed from `ayah_progress`.
- Milestones: first_surah, al_fatihah, ayat_100, al_mulk, juz_amma (juz 30), ayat_1000,
  juz_tabarak (juz 29), then each further complete juz, hafiz (all 6236). Computed, not stored.
- Titles: highest complete juz name, else none.

## Hijri dates

`hijriDate` uses `Intl` with `islamic-umalqura`, which has returned NaN on iPhone. The month
calendar, "since" line and milestone dates must check for a valid result and fall back to the
Gregorian month (calendar) or omit the date (labels). Covered by a test with a mocked bad Intl.

## Performance

Sky drawn once (no animation on this page). Shelf, ring and calendar are plain Views / one
SVG each, memoized on the summary. Surah list virtualised only past 40 rows. One extra
request (`/hifz/profile`) fetched with the summary in parallel.

## Out of scope

Hours practised; sharing the profile; SwiftUI variant (`MemorizeSwift`) keeps its current
layout for now.

## Testing

Server: unit tests for strength banding (overdue → revise), milestone computation, day accumulation and the
backfill; route test for `/hifz/profile`. Mobile: screen test for empty learner, learner in
progress, tab switching, spine tap, revise button; copy fixtures for new strings.
