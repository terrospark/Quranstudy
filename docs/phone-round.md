# Phone round

Ten minutes on a real phone. These are the things no test on a computer can settle.
Tick each line or write what you saw. Anything that fails goes back as a bug.

Setup: open the app in Expo Go. In a development build, tap the screen with three
fingers to step through every theme in light and dark (tap the chip for the next
look, hold it to switch the cycler off).

## 1. Arabic interface (Settings > Language > العربية, then restart the app)

- [ ] Reader, word-by-word: the first word of each ayah is on the right and the words run right to left.
- [ ] Mushaf page: lines read correctly, the ayah markers sit at the end of each ayah, and the two-page spread on iPad has page 1 on the right.
- [ ] Mushaf: swipe to the next page. Note which direction turns the page forward. (Open decision: see below.)
- [ ] Listen screen: words in the right order; the bead strip opens at the correct end with no visible jump on a long surah (try Al-Baqarah).
- [ ] Lessons, grammar, recite, memorisation test, roots, tafsir study: Arabic words run right to left on each.
- [ ] Back arrows point right and "forward" chevrons point left on every screen, including the Read tab, Settings and Customise.
- [ ] The down arrows in the reader toolbar, the return pill and the tafsir sheet still point down, not up.
- [ ] Word sheet shows "Word 3 · Ayah 2:255" in a sensible order.

## 2. Every theme, light and dark (three-finger tap)

- [ ] Selected tab label is readable in every look, including with a custom accent.
- [ ] Reader: "known", "learning" and "memorised" words are distinguishable from ordinary words and from each other.
- [ ] Tafsir text: highlighted phrases and Arabic chips are readable on dark and on the sepia reading style.
- [ ] Settings rows: the chevrons are visible on light themes.
- [ ] SwiftUI screens and the tab bar change colour with the cycler (if they do not, that is a limit of the cycler, not a bug in the app).

## 3. Guest (sign out, or a fresh install)

- [ ] Tap a word, then "See all occurrences": sign-in opens. Close it: you are back at the same ayah.
- [ ] Tap a word, then "Add" under "Learn this word": sign-in opens, not a dead button.
- [ ] Welcome, first step and sign-in screens are in the chosen language.

## 4. Hausa interface, largest text size

- [ ] Sign-in buttons and the guest cards do not cut off their labels.
- [ ] Dates on the Read tab show a Hausa month name (not English, not blank).
- [ ] Prayer settings: prayer names are in Hausa.

## 5. Small phone (iPhone SE) and iPad

- [ ] Nothing overlaps or runs off the edge on Today, Read, the reader toolbar and Settings.
- [ ] Ayah action buttons and the tafsir sheet buttons are easy to hit and do not trigger their neighbours.

## Open decisions these checks feed

- Mushaf page swipe direction in the Arabic interface.
- White icon on the gold disc in the recite controls with the dark Mushaf style.
- Whether the Arabic and Hausa wording (see the review table) reads naturally to a native speaker.

## Redesign (prototype match, 2026-12-07)

- [ ] Reader: the Mushaf | Study switch at the top; Mushaf offers Pages or Scroll on first open.
- [ ] Reader dock: one glass bar at the bottom (iPad landscape: a rail on the side). "Aa" opens the page panel; Reading options opens from it.
- [ ] Mushaf page: framed page with juz/hizb footer; tap an ayah and the meaning ribbon appears above the dock.
- [ ] Reader settings: four tabs Page / Meaning / Sound / Reading aids; "Match app" paper survives a restart.
- [ ] Reciters list (favourites, 30 s sample), tafsir sheet, surah chooser (Find field), Listen screen.
- [ ] Ayah menu: Save, Copy, Share, Note row at the top.
- [ ] Sign-in, welcome flow (Arabic level → Make it yours → daily portion), first-open reminders with city search.
- [ ] Today: root of the day row, prayer card with Qibla pill, settings button top right.
- [ ] Settings page + Prayer settings page; Settings › Ayah of the day page (test notification shows after leaving the app).
- [ ] Memorising plan: target card, ayah grid, then the old sky sections; one "Change" button.
- [ ] Learn path, a lesson (finish one while signed in: it must save), Words, Grammar, Review, Qibla, Portion done, Root page.
- [ ] Repeat a few in Arabic and in dark mode.
