# Listen screen (design, 2026-12-07)

## Why
Listen is a sheet of chips today. The approved reader prototype makes it a place of its own:
the ayah in front of you, the word being said lit, and the controls a listener reaches for most.

## What it is
A full screen at `/reader/listen`, opened by the reader's Listen button (toolbar and Mushaf
overlay). One React Native screen for every platform. It reuses the existing player, play
range, playback preferences and sleep timer; it adds no audio code.

Top to bottom:
1. Header: close, surah name, "Currently on" line.
2. Stage: the ayah's words, large, the said word lit; its meaning underneath. Tapping nothing here.
3. Beads: one bead per ayah on a thread, like a misbaha. Recited beads are filled, the current
   one is larger and shows its number, beads outside the play range are faint. Tap a bead to jump.
4. Transport: repeat each ayah (cycles 1, 2, 3, 5), previous ayah, play / pause, next ayah,
   speed (cycles 1, 1.25, 1.5, 0.75; hidden when the reciter cannot change speed).
5. Rows: Reciter (opens the reciter sheet), Play (shows the range, opens the existing options
   sheet), Sleep timer (cycles its choices, shows minutes left).

## Approaches considered
- Restyle the existing sheet: cheapest, but a sheet cannot hold the ayah and stays a form.
- A new full screen that keeps the sheet for the long tail of options (chosen): the common
  controls are one tap away, nothing is lost, and both platforms share one screen.
- Rebuild everything on one screen, SwiftUI and RN: twice the work, no gain for the listener.

## Jumping
The player has no "go to ayah". A jump restarts the chapter at that ayah: inside the current
range it keeps that range (as a custom range with the same bounds); outside it, it plays from
that ayah onward. The stored Play choice is not changed.

## Not in this piece
Offline audio for a surah and "Play on another device" (both need native work and a new build).

## My calls
Beads instead of the prototype's bars; rows cycle instead of opening pickers; the options sheet
stays reachable from the reader menu and from the Play row.
