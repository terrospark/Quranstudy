# Memorize tab: Orbits (design)

Replaces the mosaic design (rejected 2026-12-05). Approved mockup:
`.superpowers/brainstorm/475165-1796450884/content/orbits-v1.html`. Research behind it:
`docs/research/reports/Premium daily memorize tab.md`.

## Goal
A Memorize tab people want to open every day, without streaks, points or guilt. The tab is
one living picture of the learner's hifz, plus one clear thing to do now.

## What the learner sees (top to bottom, one dark night-sky screen in every theme)
1. **Header**: "MEMORIZE" eyebrow, the Hijri date (prayer settings' adjustment), profile button.
2. **Greeting**, chosen in this order:
   - nothing memorized or learning yet: "Welcome to your sky" + every surah you memorize becomes a light here;
   - last review 3+ days ago: "Welcome back" + nothing is lost, start with a little revision;
   - Friday: Jumu'ah, a fresh start; Hijri day 1–3: a new month, a fresh start;
   - otherwise: "As-salamu alaykum" + what is next today.
3. **The sky (Orbits)**: only surahs with memorized or learning ayat are lights.
   - Centre: today's new lesson (from the memorization plan) with its label, or "Choose what to memorize next".
   - Ring 0 (closest): surahs still being learned. Ring 1: reviewed in the last 7 days.
     Ring 2: last 8–30 days. Ring 3: older or never reviewed.
   - Brightness = freshness from `lastReviewedAt` (1 today → floor 0.35 at 60+ days; never reviewed 0.35).
     Fresh lights are gold, older ones blue-white.
   - Size grows with the surah's ayah count (sqrt), smaller when 60+ lights.
   - Partly memorized surahs carry a gold arc for the memorized share.
   - Surahs with ayat due today carry a softly pulsing gold ring.
   - Tap a light: a small card with name, "x of y ayat memorized", how fresh, "due today". Tap the centre: the lesson.
   - Rings turn slowly. Background tint follows the current prayer period (Fajr, day, Maghrib, Isha).
4. **Today's session panel**: two steps in a teacher's order, **Revise** (due ayat count and surah names)
   then **New lesson** (plan portion). Each shows done / current / later. One **Hold to begin** button
   (0.7 s press fills it, soft haptic, then opens the first unfinished step: `/review` or the method route).
   Screen readers get a normal button. Each step row is also tappable.
5. **Done state**: when nothing is due and the new lesson is done (or none planned): greeting becomes
   "Masha'Allah. That's today." and the panel offers "Test yourself" and "Revise a little more" (hifz list).
6. **More**: quiet rows for Your memorizing (/hifz), Hifz test (/hifz-test, if in MVP), Memorization plan,
   then the existing Recite card (if in MVP).

No streaks, counters of days, points, leaderboards or loss-framed copy (QF Connected Apps rules).

## Performance budget (hard requirement)
- Zero JS work per animation frame. All motion is Reanimated on the UI thread:
  one rotation shared value per ring (4), one shared pulse for all due rings, one for the centre breath.
- Lights are drawn once per data change into one static SVG per ring; the ring's View rotates as a
  native transform. No per-light animated views. Max ~10 animated views on screen.
- Stars are a single static SVG (no twinkle).
- No live blur: panels are translucent solid fills (Glass.tsx rule: glass only on floating chrome).
- Motion stops (animations cancelled) when the tab is not focused, the app is in background, or the
  OS reduce-motion setting is on (listened to live via AccessibilityInfo).
- Prayer-period tint is isolated in its own small component so the 30 s prayer clock does not re-render the sky.
- Sky model is a pure function memoised on (summary, due, plan); tap hit-testing reads the rotation once per tap.
- No new native dependency (react-native-svg + Reanimated already installed).

## Data (no server changes)
`useHifzSummary` (per-chapter learning, memorized, lastReviewedAt), `useHifzDue` (due ayat with chapter),
`useTodayNewAyat` (plan portion row and route), `useChapters` (names, ayah counts), prayer data (tint, Hijri).

## Code
- `mobile/src/features/orbits/model.ts`: pure `buildOrbits`, `freshness`, `ringOf`, `greetingKind`, `sessionSteps`.
- `mobile/src/features/orbits/OrbitsSky.tsx`, `HoldToBegin.tsx`, `useSkyMotion.ts`.
- `mobile/src/screens/practice/MemorizeOrbits.tsx`: the tab (both platforms; replaces MemorizeTabNative/Swift).
- Strings in `shared/strings/{en,ha,ar}.json` (ha/ar drafts need native review).

## Out of scope (later)
Word-study "gift" after finishing (needs a verified word source), splitting revision into recent vs old
queues on the server, SwiftUI-native sky.
