---
status: accepted
amends:
  - 0015-madinah-route-as-book-chapters.md
---

# Route endings as coloured beads ("Watch the ending fall")

The owner asked for a "mega creative interactive interface for madinah route lessons" and approved building the first piece ("go ahead"). The design canvas (Round 3: Madinah Route) proposes one system for every Route screen: a word's last vowel is a coloured bead. Gold sits above the line for -u, teal falls below it for -i, two beads are the -n (tanwin), and violet marks the feminine ة.

## Decision

1. `EndingFall` (mobile/src/features/grammar/EndingFall.tsx) is an interactive card inside the chapters that teach al- and "in"/"from" (`b1-03`, `b1-04a`, `b1-04b`). The learner picks what comes before بَيْت (nothing, فِي, مِنْ) and "a house" or "the house"; the bead springs above or below the line, and the second bead fades in or out.
2. The rules live in `ending.ts` (`endingFor`), tested on the exact vowel marks it produces.
3. Colours come from the theme (`j.gold`, `j.teal`), so they work in every palette. Selected buttons use a tinted fill with ink text. Motion is skipped when the OS reduce-motion setting is on.
4. The Arabic is plain teaching Arabic written for Jariya, set in the Arabic UI font and labelled not from the Quran, like the rest of the Route (ADR 0015). English only for now.
5. Nothing is graded or sent to Review.

## Later

The other canvas screens (the growing sentence map, near and far, matching describing words, numbers 3–10) reuse the same colours. They are designed, not built. An Arabic teacher should check all Route Arabic.
