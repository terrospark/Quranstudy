# 0032: The Learn tab says each thing once

Date: 2026-12-23
Status: accepted

## Context

The Learn tab had grown to more than two phone screens. The blue card, the row of steps and the
ladder's levels all pointed at the same next step, and the whole page of Al-Fātiḥah stood open
under them, so the doors to Review and Words were at the very bottom. The owner asked for a neater
tab without changing what it does.

## Decision

- Order: today's step, the doors to Review and Words, the Arabic Ladder in one short card,
  Al-Fātiḥah in one short card, then "Did you hear this in your salah?" on the days it asks.
- The ladder card shows the four levels side by side, marks the Learner's own, and holds the
  sentence they can say now. Any level opens the whole ladder, as before.
- The sliding row of steps is removed. The blue card opens the next step and the whole ladder
  opens any step.
- The page of Al-Fātiḥah and the surahs of the prayer move to a screen of their own,
  `/practice/fatihah`, open to guests. The card on the tab never waits for the server.
- An ayah's lesson now ends on that screen, where the ayah lights up, instead of on the Learn tab.
- A new Learner still finds the two links past the letters right under the first card (ADR 0030).

## Consequences

- Reaching an ayah of Al-Fātiḥah from the tab takes one more tap.
- Al-Fātiḥah's words and pages are drawn exactly as they were; only where they stand has changed.
- Replaces the tab layout in ADR 0022 and the placing of Al-Fātiḥah on the tab in ADR 0010 and 0029.
