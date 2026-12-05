# Memorize tab: Mushaf mosaic + guided Today card

Date: 2026-12-05. Status: approved direction, design awaiting sign-off.

## Why

The Memorize tab is a menu (Your memorizing, Review & strengthen, Hifz test) with two cards
stacked below it (today's new ayat, Recite). It doesn't say what to do now or how far the
learner has come. The user asked for a more creative redesign and picked: a mosaic of the whole
Quran as the hero, with a guided session inside a single Today card.

## Goals
- At a glance: how much of the Quran is memorized, what is due, what is fading.
- One tap to start today's work, in a sensible order.
- Feel calm and beautiful, like Islamic tilework, not like a game.

## Non-goals
- No new server endpoints or data. Uses `/hifz/summary`, `/hifz/due`, method plan state.
- No change to the session screens themselves (review, method, hifz test, recite).

## Anti-goals (fail even if it works)
- Streaks, points, hasanat counters, "don't lose your streak" pressure (QF rules).
- Shaming: a fading surah must read as a gentle invitation, never as red/alert.
- Quran text altered or shown without its source.

## Approaches considered
1. **Mushaf mosaic** (114 surah tiles, gold fill, glow when due, dim when fading). Whole journey visible.
2. **Night sky** (ayah stars, surah constellations). Most beautiful, hardest to read precisely.
3. **Guided session** (Listen → Repeat → Recite → Review → Test path). Most action-focused.

**Picked: 1 with 3 inside its Today card**, because it combines "how far have I come" with
"what do I do now" in one screen.

## Design

### Layout (top to bottom)
```
Memorize                              (profile)
 ┌──────────────── mosaic ─────────────────┐
 │  114 tiles, Mushaf order                 │
 │  "23 of 114 surahs · 512 ayat"           │
 └──────────────────────────────────────────┘
 ┌──────────────── Today ──────────────────┐
 │ ● Review 12 ayat          ○ 3 new ayat   │
 │ ○ Test yourself                          │
 │                 [ Begin review ]         │
 └──────────────────────────────────────────┘
 More: Your memorizing · Recite · Methods     (quiet links row)
```

### Mosaic
- 114 tiles, one per surah, in Mushaf order, rows read right to left starting at the top right
  with Al-Fatihah, like a mushaf. 10 columns on phones (12 rows), wider on tablets.
- Tile shape: rounded square with a subtle eight-point star (khatam) inset, drawn with
  `react-native-svg`.
- Tile state from `/hifz/summary` per chapter and the chapter's ayah count:
  - untouched: faint outline only.
  - learning: thin accent border; fill = memorized share.
  - memorized share: gold fill from the bottom, proportional to memorized/ayah count; full gold
    when the whole surah is memorized.
  - due: any `/hifz/due` row in that chapter → a soft slow glow (reanimated opacity pulse,
    off when the OS "reduce motion" setting is on).
  - fading: opacity of the gold eases from 100% (reviewed within 7 days) to a floor of 55%
    (60+ days since `last_reviewed_at`). Never below the floor, never grey or red.
- Tap a tile → `/hifz?chapter=N`. `/hifz` has no chapter param today; add one that scrolls to
  and highlights that surah (small change to `app/hifz.tsx`).
- Below the mosaic, one plain line: surahs fully memorized and total ayat memorized.
- Accessibility: the mosaic is one element with a summary label; each tile is also focusable
  with "Al-Mulk, 12 of 30 ayat memorized, review due". Legend sits under the summary line.
- Empty state (nothing memorized yet): mosaic still shows all outlines plus "Your mosaic fills
  in as you memorize" and the Today card offers to choose a starting surah (existing
  `SurahStartChooser`).

### Today card (guided session)
- Steps, in order, shown as a short checklist; the first unfinished one is the Begin button:
  1. **Review** N due ayat (`/hifz/due` count) → `/review`. Hidden when 0 due.
  2. **New ayat** from the active method plan (`TodayNewAyat` logic) → `/memorize/method`.
     Hidden when no plan; shows "Choose a method" instead.
  3. **Test yourself** → `/hifz-test` (only if `inMvp('hifzTest')`).
- A step is ticked when done today (review queue empty; method portion finished; test taken
  today is not tracked anywhere yet, so the test step is never ticked and simply comes last).
- When all are done: "Done for today. Masha'Allah" with no counter, plus a quiet "review more"
  link.
- Recite (if `inMvp('recite')`) and "Your memorizing" move to the quiet links row.

### Platforms
- One shared React Native implementation (`MemorizeMosaic`, `TodayPlanCard`). The iOS SwiftUI
  twin (`MemorizeTabSwift`) embeds them through `RNHostView`, like `ContinueSwift` does; Android
  uses them directly in `MemorizeTabNative`.
- Colours only from `useJariya()` tokens (gold = accent in nightGold/noor themes); works in
  light and dark.

### States
- Loading: mosaic outlines render immediately (chapter list is local), fills fade in.
- Error on summary/due: outlines + a small retry link; Today card still offers the method step.
- Guest: unchanged (`GuestPractice`).
- No learner profile: unchanged message.

## Left to the builder
- Exact tile size, spacing and star inset proportions; tablet column count.
- Glow timing (suggest 2.4 s ease in/out).
- Whether the per-chapter due set is derived client-side from `/hifz/due` (limit 200) or a
  count per chapter; client-side is fine for now.
- Tests: pure functions for tile state (fill, dim, due) and Today step order with unit tests;
  render tests for empty, loading, error, and all-done states.
