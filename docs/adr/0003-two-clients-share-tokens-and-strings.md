---
status: accepted
---

# Both clients stay, fed by one source of design tokens and interface strings

Jariya keeps both the Expo client (`mobile/`) and the Flutter client (`app/`). Colours, type, spacing, radii and every Interface Language string live once in a shared source and are generated into TypeScript and Dart. Neither client hand-copies a hex value or a string.

We chose this because the two clients had already drifted while copying by hand: a different default theme family (`paper` vs `noor`), different day-band names (`afterFajr` vs `fajr`), different heading faces (Fraunces vs Sora) and different tab names. Offering every Apple interface language plus Hausa, Yoruba, Swahili, Somali, Persian and Pashto, about 50 languages in all, would multiply that drift by fifty if each client kept its own strings.

## Considered Options

- **Freeze Flutter and make Expo the only client.** Halves the cost of the redesign and of translation, but gives up the Flutter client the Foundation chose to keep.
- **Keep both clients, each with its own tokens and strings.** No build step, but drift is already visible and would grow with every language.

## Consequences

- A generator step runs before either client builds, and CI fails if the generated files are stale.
- Strings are keyed by ID. Protected terms (Khatmah, Hifz, ayah, surah and similar) come from a fixed per-language list and are never machine-translated.
- Both clients need right-to-left layout mirroring for Arabic, Urdu, Persian, Pashto and Hebrew.
- Whether Flutter reaches feature parity with Expo is a separate decision.
