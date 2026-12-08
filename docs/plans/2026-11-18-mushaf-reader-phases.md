# Traditional Mushaf reader — implementation plan

Status: in progress. Each phase is implemented and tested before the next starts.

## What the repository already has

- **Data**: Quran Foundation through the app's own server (`server/src/content/routes.ts`).
  Words carry `page_number` and `line_number`, so printed page and line boundaries come from the
  dataset, never from splitting verses. `/v1/content/pages/:page/verses` already exists, and
  `useVersesByPage` / `versesByPageQuery` are in `mobile/src/api/queries.ts`.
- **Reader**: `MushafPager` (chapter-scoped, one printed page per screen, swipe, audio follow,
  marker-pen highlighter), `MushafLines` (per-line rendering, measured fitting, Arabic-Indic
  footer), `mushafPages` (page grouping), `SurahHeader` (surah frame + basmala).
- **Navigation**: `MapSheet` with Surah and Juz tabs; `AyahActions` at `/reader/ayah?key=`.
- **Typography**: Amiri Quran (SIL OFL, `mobile/assets/fonts/AmiriQuran-OFL.txt`) for Uthmani
  text, plus IndoPak and Naskh faces. Printed pages use KFGQPC Uthmanic Hafs
  (`UthmanicHafs1Ver18.ttf`, notice in `UthmanicHafs-NOTICE.txt`), whose line metrics follow
  the Madinah print. Per-page QCF glyph fonts are not bundled.

## Gaps against the spec

| Spec item | State |
| --- | --- |
| Page header (surah, juz, page) | Done — inside the page |
| Surah panel where a surah starts mid-page | Done — ornate banner and basmala on the page that opens the surah |
| Page-based navigation across surahs | Done |
| Jump to page / keyboard navigation | Done — page map, on-page page field and arrow keys |
| Reading progress (page x/604) | Done — in the page header and the on-page overlay |
| Double-page spread | Done |
| Hizb / rub al-hizb | **No data source in the app** — not fabricated; integration point only |
| QCF glyph page fonts | Not bundled; Uthmanic Hafs text face used for printed pages |

## Phases

### Phase 1 — Printed page chrome — DONE
- [x] Page header: juz on the left, Arabic surah name(s) centred, page `N / 604` on the right, with a hairline rule.
- [x] Surah panel inserted above the line where a surah begins, including mid-page (page 293: Al-Isra ends, Al-Kahf opens).
- [x] Footer page number kept, aligned under the page.
- [x] Vertical budget accounts for the real panel height, not the old 64 pt guess.
- [x] Tests: reader suite green; page grouping carries `chapterIds`.

### Phase 2 — Page-local book pager — DONE
- [x] `MushafPager` fetches page N from `/v1/content/pages/:page/verses`; swiping continues across a surah boundary.
- [x] Windowed list (3 initial, 5-page window); neighbour pages fetch as they mount.
- [x] Audio follow maps the playing verse to its printed page within the opened chapter.
- [x] `initialPage` prop and `?page=` route param.
- [x] One type size for the whole book, snapped to a 0.025 ladder (earlier phase).

### Phase 3 — Navigation and progress — DONE
- [x] Map sheet gains a Page tab with a page-number field (RN and SwiftUI).
- [x] Keyboard arrows on web (left advances, as Arabic reads right to left).
- [x] Progress in the page header: juz, surah, page of 604.
- [x] `chapterForPage` maps a printed page to its surah for navigation (tested).

### Phase 4 — Double-page spread — DONE
- [x] Width ≥ 700 shows two pages per view, odd page on the right.
- [x] Phones keep one page per screen; the same pager handles both.

### Phase 5 — Verification — DONE
- [x] `tsc --noEmit` clean; ESLint clean on the new files (ReaderScreen's 13 issues pre-date this work).
- [x] Reader suite 37 suites / 335 tests; full mobile suite 154 / 1443.
- [ ] Device pass on iPhone/iPad (user to run).

### Phase 6 — Page typesetting — DONE
- [x] Printed pages set in Uthmanic Hafs, the Madinah print's face, instead of Amiri.
- [x] One layout engine (`mushafLayout.ts`) sets every page to the printed grid: baked word-width
      tables (measured once at 100pt) feed one font size per page from the MEDIAN line and the
      15-line block. Following quran.com's measured spacing, each line is set at a tight ~19%-of-
      font-size word gap (14% of glyph height) and stretched with a bounded per-line `scaleX`
      (0.85–1.25, anchored at the right margin) so every line ends flush at both edges with even
      gaps — the Unicode approximation of the print's per-glyph positioning. Only the lines the
      print sets short are centred (`isMushafLineCentered`, scale 1).
- [x] A page's spare height becomes leading, so a 13-line page sits on the same block as a
      15-line page and a short page is centred rather than left hanging at the top.
- [x] Words carry a tight natural inter-word gap (~19% of the font size, measured from quran.com
      as 14% of glyph height); a per-line horizontal scale fills the measure so lines are flush at
      both edges with tight, even gaps, never spread wide apart.
- [x] Compact surah panel (rules, name, basmala at page size) so the panel no longer takes a
      quarter of the page.
- [x] Highlighter palette floats over the page's foot instead of taking a layout row.
- [x] One page size per book still comes from the widest measured line; the height fit may use
      the page's bottom margin but keeps a floor.
- [ ] Device pass: confirm the page reads like print at phone width.

## Reader chrome (UI pass)

- The Mushaf opens full-bleed: no header, popup pill or toolbar covers the printed page. A tap
  on the page reveals one compact overlay (`MushafOverlay.tsx`) — a quran.com-style cream pill
  with the page field, recitation play/pause (plus stop while playing), the reciter's name and a
  settings button, with marker colours / search / playback above it; a second tap hides it.
  The word-by-word layout keeps the original floating toolbar and pill.
- The reader settings sheet is grouped into Reading / Appearance / Text and translation /
  Recitation, and says when a setting applies only to the word-by-word view (the Mushaf always
  prints in Uthmanic Hafs, whatever script is chosen).
- The old blue floating gear from the screenshots is gone from the reader; there is one chrome
  system, not a header overlay plus a separate gear.
- **iOS/SwiftUI polish**: the reader chrome now reveals with a native SwiftUI spring
  (`Animation.snappy` through the `animation` modifier — opacity + a short slide run on the UI
  thread, replacing the React Native `Animated` wrapper on iOS). `ChromeHost` memoises its native
  modifier array; the audio pill isolates the ticking clock in a `memo` leaf with a formatted
  selector so a tick no longer re-renders the whole pill; the reciter sheet uses a lazy
  `LazyVStack.ForEach` like the map sheet. `@expo/ui`'s `withAnimation`/`Animation` are available
  for further native motion work.

## Mushaf final-fix UI (m04812)

High-fidelity look-alike of the quran.com / Madinah print, driven by the screenshots in
`/home/erowmajor/Documents/mushaffinalfix/` and quran.com's published design tokens. The printed
page and all its chrome are React Native on **both** platforms, so one fix covers iOS and Android.

- **Colour schemes** (`mushafStyles.ts`): `green` (Madinah Green) and `cyan` (Cyan & Pink), each a
  self-contained set of paper / ink / banner / medallion / pill colours independent of the reader
  theme. The page keeps its cream `#EEEDED` paper in day and night mode.
- **Style picker** (`MushafStylePicker.tsx`, route `/mushaf-style`): "Choose Mushaf" cards with a
  miniature page preview; reached from reader settings (Reading → Mushaf style) while in the
  Mushaf layout. Selection is persisted in reader settings.
- **Surah banner** (`SurahBanner.tsx`): filled ornate frame with arabesques and flowers (green or
  cyan with pink flowers) around a lobed cartouche holding the surah name.
- **Ayah medallions**: the Uthmanic Hafs ligature ring is tinted with the scheme's medallion
  colour, so every script gets a green or pink medallion instead of theme-black.
- **Page chrome**: left `Juz' N, Hizb M` (hizb from `hizb_number` on the page endpoint), surah name
  on the right, no `/ 604`; the header chip carries the `Page N, Juz' M` subtitle; the footer uses
  Western digits.

## Baked word widths (lag + missing-words fix)

The old layout measured ~700–1100 words per page with off-screen `<Text>` nodes living **inside
the clipped pager `FlatList`**. When `removeClippedSubviews` prevented a node from laying out, one
missing width abandoned the whole page fit, the page fell back to the maximum font size and the
first/last words were clipped; mounting/unmounting that tree on every swipe also caused the lag.

- `assets/data/mushaf-widths-*.widths` (JSON; app assets, not bundled JS) — advance widths at `MUSHAF_MEASURE_SIZE` (100) for every
  distinct string in all 604 pages, per printed face (UthmanicHafs / ScheherazadeNew /
  NotoNastaliqUrdu). Generated with Pillow 11 + libraqm from the verified page data.
- `src/features/reader/mushafWidths.ts` — synchronous `mushafWidth(family, text)` lookup with a
  positive fallback so a data drift can never blank a page, plus a per-face native-shaping scale.
- `src/features/reader/MushafWidthCalibrator.tsx` — mounted once at the pager root (outside the
  clipped list); measures ~12 anchor strings with native text to calibrate PIL/raqm widths to
  CoreText/HarfBuzz. The provider refits via `useSyncExternalStore` when the scale arrives.
- `MushafPageLayoutProvider` now takes a deterministic `containerWidth` (page width − 40) and no
  longer renders any per-word/per-line layout callbacks — one `onLayout` per page at most.

Result: no hidden measurement tree, no missing-word deadlock, no fit abandonment, and far fewer
cross-bridge layout events per swipe.

## Known limitations

- **Rub al-hizb**: not shown. Hizb itself now comes from `hizb_number` on the page endpoint and appears beside juz in the page chrome.
- **QCF page fonts**: glyph-per-page fonts are not bundled (≈100 MB); Uthmanic Hafs sets the
  printed pages, so line breaks are close to the print but not glyph-for-glyph identical.
- **Verse spanning a page**: the page endpoint returns verses that start on the page; the sampled pages never split a verse. If a verified dataset does, the continuation must be fetched from the previous page.
- **Multi-surah pages** (e.g. page 604, three surahs) use a one-panel vertical budget; verify on device.
- **Audio follow across a surah boundary**: the player is chapter-scoped, so following only works inside the opened chapter.


## Accuracy rules

- Quranic text, page numbers, line numbers and verse order come only from the dataset.
- No page is generated by splitting verses.
- Hizb is shown only if a verified source is added; until then the reader shows juz.
- Amiri Quran's licence (OFL) is already in the repository.
- Uthmanic Hafs comes from KFGQPC via quran.com; `assets/fonts/UthmanicHafs-NOTICE.txt`
  records its source and the terms under which it is used.
