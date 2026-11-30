# Mushaf page — design review and frame spec

**Status:** design review of the page frame (screenshot, 2026-11-18); no source changes.
**Scope:** the single portrait Mushaf page — page chrome, surah banner, bismillah, body lines, ayah markers, footer.
**Relationship to existing work:** refines the page surface described in
`docs/superpowers/specs/2026-11-17-mushaf-book-design.md` (§2 "Target UX", §3 page model). That spec covers the pager, data model and phases; this one covers the visual frame itself.

**Reference frame:** 1125×2436 px = 375×812 pt at @3x (iPhone X-class). All positions below are derived from that frame and are approximate; re-measure on device before treating them as a contract.

---

## 1. Anatomy

| # | Element | Notes |
|---|---------|-------|
| 1 | Page chrome — `Juz' 7` (left), `Al-An'am الأنعام` (right) | Latin sans + calligraphic Arabic on one line |
| 2 | Ornamental surah banner | Framed cartouche with two medallions and the surah name |
| 3 | Bismillah | Stylised, centred, distinct from body font |
| 4 | Body lines | Uthmanic text, justified, 13 lines on this page |
| 5 | Ayah markers | Ornate circular medallions with Arabic-Indic numerals |
| 6 | Page footer | `١٢٨`, centred, hairline rule |

Implementation surfaces: `mobile/src/features/reader/MushafLines.tsx` (lines, footer),
`mobile/src/features/reader/SurahHeader.tsx` (banner + bismillah),
`mobile/src/features/reader/ReaderScreen.tsx` (chrome, safe-area padding).

---

## 2. Measured grid (approx.)

| Element | Position (pt from top) | Size / spacing |
|---|---|---|
| Chrome text centre | ~51 | ~15 pt |
| Banner top | ~134 | height ~35 |
| Bismillah centre | ~185 | — |
| Body first line centre | ~211 | line pitch ~46 |
| Body last line centre | ~764 | 13 lines |
| Footer numeral centre | ~797 | — |
| Side margins | — | ~30 left, ~29 right |

**Consequence:** the frame is **full-bleed** — the page runs from the status bar to the
physical bottom edge, and 13 lines + banner + basmala consume the entire 812 pt.

**Conflict with the implementation.** `ReaderScreen.tsx:382` pads the list by
`insets.bottom + BOTTOM_CLEARANCE`, and `BOTTOM_CLEARANCE = 56 + 8 + 64 + 16 + 24 = 168`
(`ReaderScreen.tsx:42`). The live build therefore reserves ~168 pt + the home-indicator
inset at the bottom. The frame assumes none of that. **This is the central open question**
(§7): floating chrome over a full-bleed page, or a shorter page above persistent chrome.

---

## 3. Colour

The frame samples to approximately `#121212` background and `#FFFFFF` text. That is
**not** the token the app defines for night reading.

| Role | Existing token | Value | Frame | Recommendation |
|---|---|---|---|---|
| Page background | `night` (`readingStyles.ts:20`) | `#15171A` | ~`#121212` | Use the token |
| Body text | `night` | `#D8D4CC` | `#FFFFFF` | Use the token; white only for `highContrast` |
| Accent / headings | `night` | `#D7B56D` | white | Keep gold for ornament if desired |
| Dark app chrome | `paperDark.bg` (`palettes.ts:228`) | `#0E141B` | ~`#121212` | Align page and chrome |

Pure white on near-black is ~17:1. For long-form Uthmanic text that causes halation
around thin strokes. `#D8D4CC` on `#15171A` is ~12:1 — still comfortably above WCAG AAA
for body text, without the glare. Reserve pure white for the `highContrast` style.

**Do not hardcode page colours.** They must flow from `readingStyleColors()` so the
`paper` / `easy` / `night` / `highContrast` styles all work.

---

## 4. Typography

- **Body:** Uthmanic face, justified per line, ~46 pt line pitch against ~30 pt glyphs
  (≈1.5×). The ratio is acceptable, but harakat clearance is visually close — verify at
  the minimum font scale and with larger Dynamic Type before tightening further.
- **Ayah numerals:** Arabic-Indic inside medallions. At 13 pt-scale numerals inside an
  ornate ring the digit is the least legible element on the page; consider enlarging the
  numeral relative to the ring, or using a simpler marker at small sizes.
- **Footer:** the implementation renders 13 pt `NotoKufiArabic-Regular` in `j.muted`
  (`MushafLines.tsx:480,497`); the frame shows a larger, brighter numeral. Pick one.
- **Chrome:** Latin sans and calligraphic Arabic share a baseline but not a size or
  weight. See §5.5.

---

## 5. Issues, prioritised

### P0 — Footer collides with the home indicator (in this frame)

The numeral centre sits at ~797 pt on an 812 pt screen — roughly 19 pt *below* the 34 pt
bottom safe area. If the full-bleed model is adopted, the footer must be inset by
`insets.bottom`, or moved into the page margin above it. In the current build the
`BOTTOM_CLEARANCE` padding already prevents this, so **the fix belongs to whichever model
is chosen**, not to both.

### P1 — Numeral systems are mixed on one screen

`Juz' 7` uses Western `7`; the footer and ayah markers use Arabic-Indic. Choose one
system for the page. Recommendation: Arabic-Indic throughout for the Mushaf surface, with
Western digits as an explicit accessibility/settings option.

### P1 — Chrome duplicates the banner

`Al-An'am الأنعام` in the chrome and the surah name in the banner directly below say the
same thing twice within ~85 pt. Either keep the chrome to a quiet single line (Juz' and
page only) and let the banner carry the name, or reduce the banner to a rule.

### P2 — ~84 pt of dead space between chrome and banner

Between the chrome baseline (~51) and the banner top (~134). If deliberate breathing
room, document it; if not, it is the cheapest place to reclaim vertical space for the
chrome/bleed decision in §2.

### P2 — Chrome typography

Latin sans beside calligraphic Arabic at different optical weights reads as two systems.
Pick one treatment: all-Latin chrome, or Arabic-led chrome with the transliteration
secondary and smaller.

### P3 — Transliteration

`Al-An'am` and `Juz'` use straight apostrophes. In a text-first app use `Al-Anʿām` and
`Juzʾ` (or a consistent house style), and apply it everywhere the names appear.

---

## 6. Accessibility and resilience

- **Safe areas:** the page must respect `insets.bottom` and `insets.top`; do not rely on
  the status bar for the top inset.
- **Contrast:** body text ≥ 7:1 against the page background in every reading style;
  `highContrast` is the only style that should reach pure black/white.
- **Dynamic Type:** the body is Uthmanic and should scale with the reader's font scale,
  not the system text size, but chrome and footer must still respect system scaling.
- **Screen readers:** chrome and footer are labels; body words keep their existing
  accessibility elements and tap targets (`MushafLines.tsx`).
- **Reduced motion:** page-turn animation must degrade to a flat translation.

---

## 7. Open questions

1. **Full-bleed or inset page?** Does the page run under the home indicator with floating
   chrome (this frame), or sit above persistent chrome (current `BOTTOM_CLEARANCE`
   implementation)? This decides P0 and the usable line count per page.
2. **Which colour source wins?** Should the Mushaf page use the `night` reading token, or
   is a distinct near-black page palette intended for the book surface?
3. **Numeral system** — Arabic-Indic everywhere, or a setting?
4. **Chrome content** — Juz' + page, or Juz' + surah? The banner may already answer this.

---

## 8. Acceptance checklist

- [ ] Footer and last body line clear `insets.bottom` by ≥ 8 pt on a notched device.
- [ ] Body text uses `readingStyleColors()`, not a literal `#FFFFFF`.
- [ ] Body contrast ≥ 7:1 in `paper`, `easy`, `night`; `highContrast` reaches 21:1.
- [ ] One numeral system on the page, or an explicit setting.
- [ ] Ayah numeral legible at the smallest supported font scale.
- [ ] Chrome and banner do not repeat the same name without a reason.
- [ ] Verified on a small phone (SE-class) and a large one, light and dark.
