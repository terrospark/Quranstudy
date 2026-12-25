---
status: proposed
---

# One colour sets the whole app

The founder saw three different blues on Today, and asked for themes that are simpler, that match everywhere, and that let a Learner choose any colour.

The blues came from the palettes. Each of the seven themes was a list of some forty hand-written colours, so the portion card, the buttons and the Hisnul Muslim cover could each hold a different blue. An accent then replaced some of them and not others.

## Decision

- A theme is now three things: a **colour**, an **ornament** (gold, silver, or matching the colour), and for three themes a page tone of its own. `mobile/src/theme/dye.ts` works out every other colour from those.
- Each part of the app has a fixed luminance, light and dark. Contrast depends only on luminance, so words read the same whatever the colour. The work is done in OKLCH.
- Buttons hold the exact colour picked wherever it stands out from the page and a label can be read on it. Where it does not, the colour moves only as far as it must, keeps its hue, and the screen says it was adjusted.
- Yellow is the one exception to keeping the hue: deepened, it leans to amber, or to green on its lime side, because a plain dark yellow is mud.
- Right answers have one green of their own. Errors are always red, the first of three reds that reads on the page and does not look like the theme's colour. A shape or a word goes with both.
- The seven themes stay, as ready-made choices. The accents and the presets are gone. A saved accent becomes the picked colour, with a matching ornament.
- One screen holds all of it: a small preview of Today, twelve named colours, any colour, the ready-made themes, light or dark, and "Back to Jariya blue". Nothing is saved until Apply.
- iPhone uses the system colour picker. Android and the web use three strips and a colour code, so no native module is added.
- The four printed Mushaf styles and the Tajweed colours do not follow the theme. Only the "Match app" page does.

## Considered Options

- **Correct the seven palettes by hand.** Rejected: it mends today's mismatch, and the next colour added brings it back. It cannot offer any colour.
- **Material's colour system.** Rejected: it gives a second and third colour of its own next to the one picked, which is the mismatch again, and it has no gold.
- **Use the picked colour everywhere, untouched.** Rejected: yellow, white and black make words unreadable, and bright colours flood a dark screen.
- **A control for how deep the dye is.** Rejected: most of its steps look the same.

## Consequences

- The ready-made themes changed a little. In dark, Lapis buttons are a mid blue in place of a pale one.
- A new part of the app takes its colour from the palette. A hand-written colour in a screen brings the mismatch back.
- `mobile/src/theme/__tests__/dye.test.ts` holds the contrast of words and icons on the page, cards and tracks, and of buttons on the page and cards, for all the themes, hard picks and a spread of colours.
- The new Arabic and Hausa words need a native speaker.
