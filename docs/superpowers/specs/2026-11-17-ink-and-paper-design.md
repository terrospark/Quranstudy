# Ink & Paper — a design of our own

Date: 2026-11-17
Status: approved by owner (identity, Read tab layout, reader bars, order of work)

## Why

The Sand design (2026-11-11 spec) was built from screenshots of another Quran app (Yawm):
its palette was measured from them, and the Read home, reader bars, practice gauge and
settings banner copy its layout. Jariya needs its own look before it ships. This spec
replaces Sand everywhere, with the Read tab and the reader first.

## Identity

Calm and editorial, like a well-printed study book.

- **Paper, ink and one accent.**
  - Light: paper `#F5F2EA`, raised paper `#FBF9F4`, ink `#14202D`, secondary ink `#4A5666`, hairline `#DCD6C8`, accent cool blue `#2F5D8C`, accent on dark text `#FFFFFF`.
  - Dark: paper `#0E141B`, raised `#161E27`, ink `#E9E4D8`, secondary `#A3AEBB`, hairline `#2A3441`, accent `#8DB8EA`.
  - High contrast variants keep the existing `palette(family, dark, highContrast)` rules. Every text/background pair is ≥4.5:1 and every control is ≥3:1; add a test that checks this.
- **Hairlines over boxes.** Lists are rows separated by 1px hairlines with generous padding. Use cards only where content is a single object you act on (Continue, a word card). Card = raised paper, radius 14, hairline border, no shadow. No gradients anywhere, and no star badges, flames or gold rings.
- **Type.** Headings use Fraunces SemiBold, which is already bundled. Body and UI use Inter, and Figtree is dropped from UI. Reading translation uses Crimson Pro. Arabic faces are unchanged. Large titles are left-aligned. Section labels are small caps, tracking +0.6, secondary ink.
- **Number marks.** The surah number sits in a thin circle outline, 28pt, in a secondary-ink stroke. It is not a star or a filled badge. The ayah-end marker in the reader stays the Arabic ornament glyph.
- **Icons.** SF Symbols on iOS, as now, in monochrome ink. Use the accent only for the one primary action on a screen and for selection.
- **Motion.** Short fades and slides (≤200ms) that respect Reduce Motion. No bouncy springs on lists.

Add the palette as a new family, `'paper'`, in `src/theme/palettes.ts`, and make it the default. Migrate stored settings so that `'sand'` becomes `'paper'` (bump the persisted version), then delete the `sand` family. `noor` and `nightGold` stay as alternatives, but restyle them so none of them use Sand components.

## Read tab (new layout)

Top to bottom:

1. **Large title** "Read" with a search button (it opens the existing search) and a "Go to" button. "Go to" opens a sheet: surah, juz, page or ayah key such as `18:46`.
2. **Continue block** (if there is a last position). It is a card with:
   - a small caps label "CONTINUE"
   - the surah name and ayah key
   - the first ~2 lines of that ayah's translation in Crimson Pro, ending with an ellipsis
   - a trailing "Resume" accent text button
   
   Tapping anywhere on the card resumes reading. A quiet secondary line shows today's reading time if it exists. There is no streak, no points and no week circles here.
3. **Index.** The list header is a small caps label with a menu button on the right: "Surahs ▾", which switches to Juz or Pages. This replaces the Surah/Juz/Hizb/Page segmented pill. Hizb is dropped from this screen but stays reachable from Go to.
   - **Surah row:**
     - the number mark
     - the transliterated name (Inter Medium) with "7 āyāt · Makkah" in secondary ink underneath
     - the Arabic name on the trailing side
     - a 2px accent underline segment under the row, showing progress only when partly read
     
     There are no rings or stars.
   - **Juz and Page rows** follow the same pattern.

Delete these components once nothing uses them: StatsStrip (RN + Swift), the Continue carousel, SegmentedPill, StarBadge, ProgressRing and ArcGauge. If any of them still has a real use, rewrite it in the new style and give it a neutral name.

## Reader

- **Top header.** A plain bar with Back, the surah name (centred, Inter SemiBold) and on the trailing side **Aa** (reader settings) plus a "more" menu. The menu holds tafsir, surah info, map and the other existing header buttons. The floating audio pill at the top is removed.
- **Bottom bar.** One bar owns all playback:
  - play/pause
  - the current ayah key
  - the reciter name, which opens the reciter sheet when tapped
  - a thin progress line along its top edge
  - a button that opens the playback sheet (repeat, range, speed)
  
  It sits on raised paper with a top hairline. When the native accessory/blur is used, keep it subtle. The old blurred multi-button toolbar is replaced by this bar. Anything else it held moves into the "more" menu.
- **Hiding.** A tap on the page background hides both bars (the polish build adds this behaviour; keep it). The bars never hide while VoiceOver is on.
- **Surah header.** No decorative frame image. Show the Arabic surah name large, then the transliteration and meaning in small caps, then the Bismillah, all centred and separated by a hairline.
- **Ayah tiles.** No card background in word-by-word layout. Ayahs are separated by hairlines. The translation is in Crimson Pro and the ayah number is a small number mark at the start. The Translation | Tafsir tabs become a quiet text switch: underlined accent on the selected one.
- **Page styles.** Classic, Paper, Easy, Night and High contrast keep working. "Classic" now maps to the new paper palette.

## Rest of the app (same rules, lighter touch)

- **Today:** hairline sections and serif section titles. The prayer card coming next will follow this spec.
- **Practice:** replace the teal ArcGauge with a plain stat line ("312 of 4,817 words · 6% of the Qur'an's words"), shown as a thin linear bar. Remove the teal gradient. Buttons use the standard prominent and bordered styles.
- **Settings:** remove the gradient Share banner. Settings is a grouped list with monochrome icons, and Share is an ordinary row.
- **Sheets:** raised paper with a grabber, Fraunces titles and hairline groups.
- **Session complete / Reflect:** no flame or gradients. Use a quiet summary card with time and ayahs read, and one accent button.
- Both UI paths (React Native and the SwiftUI `@expo/ui` screens) get the same treatment.

## Out of scope

The app icon and splash screen, the prayer-times feature (next spec), and any change to the data or behaviour of the screens.

## Verification

- `tsc` is clean and the jest suite passes, with snapshot/label tests updated rather than deleted.
- A contrast test covers the new palette (light, dark and high contrast).
- `grep -r "ui/sand" mobile/src mobile/app` returns nothing.
- Owner check on the phone: Read tab, reader, Today, Practice and Settings, in both light and dark.
