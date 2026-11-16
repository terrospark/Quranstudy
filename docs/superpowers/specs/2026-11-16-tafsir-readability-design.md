# Tafsir readability

Date: 2026-11-16. Branch: feat/sand-redesign. Owner asked (m01221): "go ahead with 1 - 4. also add
other different looks reading style in reading control to switch to". Never change tafsir wording.

Files: mobile/src/features/tafsir/{TafsirSheet.tsx, TafsirText.tsx, tafsirBlocks.ts, AyahStudy.tsx},
mobile/app/reader/tafsir.tsx. Fonts loaded: CrimsonPro (font.reading/readingBold), Figtree (font.ui*),
Inter, AmiriQuran (QURAN). Persisted zustand stores live in mobile/src/state (see learner.ts pattern).

## 1. Reading controls
- New persisted store `mobile/src/state/tafsirReading.ts`: { size (0.85–1.6, step 0.1, default 1),
  style (see below), showArabic (default true) }.
- An "Aa" button in the Tafsir sheet header opens a small reading-controls panel (inline popover or
  bottom panel inside the sheet): A− / A+ with the current percent, a row of style swatches, the
  "Arabic quotes" switch, and the Listen button lives in the sheet header (not in the panel).
- Remove the maxFontSizeMultiplier cap on tafsir body text so iOS Dynamic Type applies fully
  (keep caps on the small header chrome only).

### Reading styles (swatches, each shows "Aa" in its own colours/font)
| Style | Font | Background / text | Line height | Column |
|---|---|---|---|---|
| Classic (default) | CrimsonPro serif | sheet colours (Sand) | 1.55 | full |
| Paper | CrimsonPro serif | warm sepia #F4ECD8 / #3B2F22 | 1.6 | full |
| Easy | Figtree sans | Sand, slightly larger base size (+8%) | 1.75, extra paragraph spacing, letterSpacing 0.2 | max 560pt, centered |
| Night | Inter sans | #15171A / #D8D4CC, gold headings | 1.65 | full |
| High contrast | Figtree SemiBold-ish (Figtree-Medium) | #FFFFFF / #000000, underlined links | 1.7 | full |
Arabic quotes always keep the Quran font and RTL. Style colours apply to the tafsir reading area
(and the sheet background under it), not the app theme.

## 2. Listen
- Add `expo-speech` (`npx expo install expo-speech`; it works in Expo Go).
- ▶ Listen / ❚❚ Pause / ■ Stop in the sheet header. Speaks the English paragraphs in order
  (skip Arabic blocks, or speak them with language 'ar' only if a voice exists — simplest: skip),
  highlights the paragraph being spoken (soft gold background) and scrolls it into view.
- Stops when the sheet closes, the level or ayah changes, or Quran recitation starts; pause any
  playing recitation when Listen starts (use the existing playback store).
- Rate control not needed now; use the system default rate.

## 3. Arabic quotes switch
- When off, each Arabic block (and inline Arabic run longer than ~3 words) collapses to a small
  chip "Arabic quote ›" that expands in place on tap. Accessibility label says so.

## 4. Breaking up long passages
- Reading time under the source title: "6 min read" (words / 200, min 1).
- Moderate and Detailed: show the first ~4 paragraphs (or ~1,200 words, whichever first) then a
  "Continue reading ›" button that reveals the next chunk; repeat until the end.
- A thin progress bar at the top of the reading area that tracks scroll position.

Tests (jest) for: store persistence/defaults/clamping, style selection changing font/colours,
Arabic collapse, reading time, chunking, Listen calling Speech.speak per paragraph and stopping on
close. Both iOS SwiftUI and RN paths use the same TafsirSheet (it is RN-only today), so no Swift twin.
