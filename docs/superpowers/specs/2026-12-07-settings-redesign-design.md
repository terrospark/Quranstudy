# Settings redesign (design, 2026-12-07)

## Why
Settings was a long list of links. The approved prototype puts the look first, lets you narrow
the screen to one part, and gives listening a home of its own.

## What changed
Both versions of the screen (SwiftUI on iPhone and iPad, React Native elsewhere) share
`mobile/src/features/settings/sections.ts` and now read, top to bottom:

1. Filter: All, Look, You and your family, Reading, Listening, Reminders and prayer, Help and
   about. A filter shows only that part; All shows everything. It resets when Settings closes.
2. Look: the live preview (React Native), light or dark applied at once, then Customise and
   Reset tips.
3. You and your family: profile and family, or the guest card.
4. Reading: unchanged rows.
5. Listening (new): the reciter, by name, and "Dim other ayahs while playing".
6. Reminders and prayer: the existing panels.
7. Help and about: share, donate, version, what's new, privacy, acknowledgements.

Every row that existed still exists and does what it did.

## Approaches considered
- Pull every theme control (theme family, glass, Mushaf page) onto Settings, as the prototype
  draws it: duplicates Customise, whose changes are a draft you Apply. Two ways to change the
  same thing, one instant and one not, is confusing.
- Filter plus a light Look card, keeping Customise for the rest (chosen).
- Split Settings into one screen per part: more taps for a screen people scan.

## My calls
Light or dark is the only look control on Settings and applies at once. The SwiftUI version
has no drawn preview (it would need a hosted React Native view inside the list). Language stays
where each version already had it.

## Not in this piece
Search inside Settings; theme swatches, glass and Mushaf page on the Look card.
