# Guide hints: interactive, animated, smart (short design)

Date: 2026-12-21. Branch `feat/guide-hints` (stacked on `fix/child-menu-covers-lock`).
Request: "make guide hints more interactive, animated and smart." Built on the default I proposed (rework the existing hints only); the question of adding hints to Today, Memorize and Practice was not answered, so those are out of scope here.

## Why

A new person should learn the Reader by doing things, not by reading six cards in a row.

## Today

- Reader: six text cards in a row above the bottom bar (`mobile/src/features/reader/ReaderTips.tsx`,
  texts in `readerShell.tips`). They point at nothing, do not move, and all six are gone for good at
  the first word tap (`markTipSeen('reader')` in `MushafLines.tsx` and `VerseTile.tsx`).
- Two one-line cards (`mobile/src/ui/Tip.tsx`): tafsir sheet ("Tap Aa…") and the Practice word list.
- Store `jariya.tips` (`mobile/src/state/tips.ts`): a list of seen ids. Settings › "Show tips again" resets it.

## Goals

1. **Interactive.** A hint never blocks the page. The thing it is about stays live; doing it ticks the
   hint and closes it. "Not now" and "Skip tips" stay for those who want them.
2. **Animated.** The bubble fades and slides in from the side of its target; the target itself
   breathes (soft scale and ring); a tick shows on completion. With Reduce Motion: no slide, no
   breathing, a still ring.
3. **Smart.** One hint at a time, at a quiet moment, and only for things the person has not done yet.

## Non-goals

- No new hints on pages that have none (Today, Memorize, Practice home, Quran Lock).
- No native (Swift/Kotlin) code: this ships by a JS-only build. Only effects the installed
  `@expo/ui` already offers (`scaleEffect`, `opacity`, `animation`, `overlay`).
- No drawing on the Mushaf page: the "Tap any ayah" hint lights no ayah. It shows a small tapping
  mark inside its bubble instead. (My call: the reader's page code is the most fragile part of the app.)
- Nothing leaves the phone. No analytics.

## Anti-goals

- A hint that covers Quran text the person is reading, or that shows during recitation.
- A hint that keeps coming back after it was skipped.
- A long-time user who dismissed the old tips seeing any of them again after the update.

## Approaches considered

- **A. Classic coach marks**: measure the button, dim the screen with a cut-out, block taps elsewhere.
  Precise, but on iPhone the Reader's header and bottom bar are SwiftUI views whose inner buttons
  cannot be measured from JS, and a blocking layer stops reading.
- **B. The target breathes, the bubble sits beside it, nothing is blocked.** (Picked.) Works the same
  for React Native and SwiftUI buttons because each button animates itself from a `hinted` prop;
  the bubble only needs to know which region it belongs to (above the bottom bar, under the header,
  inside a sheet), plus an arrow when the horizontal position is known.
- **C. Keep the cards and only animate them.** Cheapest, but not interactive and not smart.

## The hints (existing texts, existing translations)

| id | text today | done when | where the bubble sits |
|---|---|---|---|
| `reader.ayah` | Tap any ayah | a word or ayah is tapped | above the bottom bar, no arrow |
| `reader.listen` | Listen | Play is pressed, or Listen opened | above the bottom bar, at Play |
| `reader.mode` | Mushaf or Study | the mode switch is used | under the header |
| `reader.surah` | Go to another surah | the surah name is tapped | under the header |
| `reader.page` | Make the page yours | the "Aa" panel is opened | above the bottom bar, at Aa |
| `reader.voice` | Or just say it | the microphone is tapped | above the bottom bar, at the mic |
| `tafsir.size` | Tap Aa to change the size… | Aa is tapped in the tafsir sheet | where the card is today |
| `practice.word` | Tap a word to see its meaning… | a word is tapped | where the card is today |

A hint is only eligible when its target exists on this screen (microphone only with voice commands,
mode switch only where it is drawn, Listen only when offered). That also covers a child's phone.

## Rules (my calls unless marked)

- **Done by doing, with or without a hint.** Each of the "done when" actions records the hint as
  done even if its hint never showed. A done hint never shows.
- **Skips.** "Not now" hides the hint for this visit and counts one skip; two skips retire it.
  "Skip tips" stops every hint on the phone until "Show tips again".
- **Visits.** A visit is one mount of the screen. At most two hints per visit; the second only if
  the first was completed by doing, never after a skip.
- **Quiet moment.** A hint appears only after the screen has been quiet for 1.5 s: not loading, no
  sheet, panel, chooser or selection open, nothing playing, controls visible. It hides the moment
  that stops being true and comes back when it is quiet again.
- **Order.** The table order above; the first eligible, not done, not retired hint.
- **Old store.** `jariya.tips` is read once: `reader` seen → all six reader hints done; `tafsir`
  and `practice` likewise. "Show tips again" clears both stores.
- **Storage.** `jariya.hints` v1 in AsyncStorage: `done`, `skips`, `stopped`. Per-visit counts stay in memory.
- **Words.** Reuse the existing titles and bodies. New strings only where there is none ("Not now");
  progress is shown as dots, not as "Tip 1 of 6". Plain wording; `plainCopy.test.mjs` must pass.
- **Accessibility.** The bubble is announced when it appears; buttons are at least 44 pt; the
  breathing changes nothing a screen reader sees.

## Shape of the code

- `mobile/src/features/hints/`: `catalog.ts` (ids, order, texts, region), `store.ts` (persisted),
  `engine.ts` (pure: which hint next, given store + visit + eligibility + quiet), `useHint.ts`
  (per-screen hook: the current hint, `did(id)`, `notNow()`, `stopAll()`), `HintBubble.tsx`,
  `HintPulse.tsx` (React Native wrapper that breathes), `hintDid(id)` for callers outside React.
- Reader: `ReaderTips` becomes a thin user of `useHint`/`HintBubble`; the bottom bar (both
  `ReaderDock` and `ReaderDockSwift`, and `ReaderRail`) and the header pieces take a `hinted` id and
  breathe; the existing `markTipSeen('reader')` calls become `hintDid('reader.ayah')`.
- `Tip.tsx` keeps its place and look for tafsir and practice, drawn through `HintBubble`.

## Tests

Engine (order, eligibility, skips, two-per-visit, quiet, old-store read), bubble (did → tick → gone;
Not now; Skip tips; Reduce Motion), reader wiring (each action records its hint), settings reset.
SwiftUI breathing and bubble positions cannot be tested here: device check.

## Left to the builder

Exact timings and easing, the dots, arrow maths per layout (an arrow is drawn only when its
position is known; otherwise the bubble has none), file-level splits.
