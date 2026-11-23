# Mushaf book reader — design and implementation map

**Status:** design only; no source changes.  
**Goal:** make reading feel like opening a real 604-page, 15-line Medina mushaf while preserving Jariya’s existing reading, audio, highlight, and settings behavior. Expo Go is a hard constraint: no custom native modules.

## 1. Current state map

### Routes and screens

- `mobile/app/(tabs)/read.tsx:28-31` chooses `ReadSwift` on supported iOS and `ReadNative` otherwise. The lists are surah/juz entry points, not the reader. They navigate to `/reader/:chapter` or `/reader/:chapter?verse=...` (`:134-139,213-263`).
- `mobile/src/screens/read/ReadSwift.tsx:175-240` is the SwiftUI **Read tab** only. It exposes saved-place resume and surah/juz starts; it does not implement a SwiftUI Mushaf reader.
- `mobile/app/reader/[chapter].tsx:5-17` validates 1–114 and mounts `ReaderScreen`, with an optional initial verse.
- Reader sheet routes registered in `mobile/app/_layout.tsx:53-63` and implemented under `mobile/app/reader/`: `word.tsx`, `ayah.tsx`, `ayah-words.tsx`, `settings.tsx`, `playback.tsx`, `reciter.tsx`, `info.tsx`, `map.tsx`, `tafsir.tsx`, and `tajweed.tsx`. They are existing interaction surfaces to retain; no page-jump or Mushaf chooser route exists.
- `mobile/src/features/reader/ReaderScreen.tsx:64-114,274-403` owns reading, settings, audio, saved position, and overlays. Its content is a vertical FlashList, even when `layout === 'mushaf'`.

### Fetch and layout flow

1. `ReaderScreen` calls `useChapters()` for names/bismillah metadata and `useVerses(chapter, translationId)` (`mobile/src/features/reader/ReaderScreen.tsx:85-90`).
2. `mobile/src/api/queries.ts:64-86` fetches all chapter verses from `/v1/content/chapters/:chapter/verses`, paginating at 50 until `nextPage` is null; React Query caches it indefinitely. The reader does not fetch by page.
3. `mobile/src/features/reader/MushafLines.tsx:20-47,49-112` defines tokens, line/page items and `groupMushafLines()`, grouping words by page and line. `mobile/src/features/reader/MushafLines.tsx:124-174` decides fitting/alignment; `mobile/src/features/reader/MushafLines.tsx:191-291` measures page line widths; `mobile/src/features/reader/MushafLines.tsx:304-481` renders word taps, long presses, recited-word feedback, and highlights. `mobile/src/features/reader/ReaderScreen.tsx:123-137,328-356` builds all chapter lines and gives all of them to one layout provider/FlashList.
4. `mobile/src/features/reader/pageRange.ts:4-13` finds a page’s verse range only inside an already-fetched chapter. It cannot fetch a complete page crossing a surah boundary.
5. `mobile/src/api/types.ts:23-57` models word `pageNumber`/`lineNumber` and verse `pageNumber`/`juzNumber`, but no hizb. `mobile/src/api/parse.ts:94-128` parses these values. `mobile/src/features/reader/script.ts:4-37` selects text/font per word; it does not select a printed edition or its page layout.

### Available API data; concrete gaps

- **Page endpoint already exists:** `GET /v1/content/pages/:page/verses`, validated for pages 1–604 and proxied to Quran Foundation `/verses/by_page/:page` (`server/src/content/routes.ts:119-123`). It uses shared `verseQuery()` and `per_page=50`; no new URL is required for a page pager.
- **But line metadata is not guaranteed by the current server query.** `server/src/content/routes.ts:40-46` requests verse fields `text_uthmani,chapter_id` and word fields `text_uthmani,text_uthmani_tajweed,text_imlaei,text_indopak,verse_key,location`; `line_number` is absent. The mobile parser expects it, and `docs/mushaf-layout.md:3-15` documents Quran Foundation’s `word_fields=line_number`. Request line number explicitly and include page/juz fields as supported by the upstream API; test the returned payload. Do not assume current field selection yields a valid 15-line page.
- The page route fixes `per_page=50` and does not accept page/per-page pagination parameters (`server/src/content/routes.ts:119-123`). A client page query should verify response completeness and follow pagination if present; alternatively make the backend route pagination-aware. Normal pages are expected to contain fewer than 50 verses, but that is not a completeness contract.
- `server/src/content/routes.ts:61-87` proxies and caches content; `server/src/cache/contentCache.ts:21-38,53-77` provides LRU, in-flight coalescing, and configured TTL capped at seven days. `mobile/src/api/client.ts:16-43,87-113` supports aborts/timeouts, and React Query adds in-memory caching. Reuse these; do not build a second content cache.
- `mobile/src/features/reader/SurahHeader.tsx:13-15,51-98` already provides an ornamental surah name and bismillah, but only as a surah list header. `mobile/src/features/reader/ReaderScreen.tsx:307-310,354` renders it once per chapter, not at actual surah starts inside page content.
- Current saved position is a **single resume/bookmark path**, not a multi-bookmark collection: `mobile/src/state/readerPosition.ts:5-18` persists `/reader/:chapter?verse=...`; `mobile/src/features/reader/readerChrome.ts:9-17` stores the playing ayah or visible ayah. Reader saves on background/unmount (`mobile/src/features/reader/ReaderScreen.tsx:240-258`). `mobile/src/screens/read/ReadSwift.tsx:195-199` exposes resume.
- `mobile/src/features/reader/useAutoScroll.ts:13-27,28-126` follows audio by vertical scrolling and pauses after user scroll. Page mode must instead map the playing verse to a page and turn only when it leaves the current page; keep recited-word highlighting and manual-navigation pause.
- `mobile/src/features/reader/readerSettings.ts:14-49,76-127` persists script/layout/style/highlight/audio settings. `mobile/src/features/reader/ReaderSettingsSheet.tsx:112-241` exposes existing script and theme options. `mobile/src/features/reader/userHighlights.ts:10-38` persists local word/ayah marks; `mobile/src/features/reader/highlight.ts:68-82` provides `markStyle`. Keep these same keys/semantics.
- Interaction links: `mobile/src/features/reader/MushafLines.tsx:380-481` routes word tap to `/reader/word?loc=...`, long-press to `/reader/ayah?key=...`; `mobile/src/features/reader/WordSheet.tsx:52-72,114-128` supports word lookup/highlight; `mobile/src/features/reader/AyahActions.tsx:17-56` supports ayah highlight, playback, word study, tafsir, and completion. `mobile/src/features/reader/AudioPill.tsx:15-31,50-77` and `mobile/src/features/reader/ReaderToolbar.tsx:21-65` retain audio, translation/search, bookmark, settings.
- Supporting hooks: `useVerse` reuses chapter verse cache (`mobile/src/features/reader/useVerse.ts:19-30`); `useRecitation` is in `mobile/src/api/queries.ts:96-97`; reader also uses `useKnownWords`, `useDailyPortion`, `useMarkDone`, `useReadingTimer`, `useCollapsingBar`, `usePlaybackSheet`, `usePlayAction`, and `useNowPlayingMeta`. Preserve these where the feature still applies.
- Runtime: `mobile/package.json:5-43` has Expo ~58, RN 0.88, Reanimated 4.7.1, Gesture Handler ~3.3, Worklets, FlashList 2.3.2; no `react-native-pager-view`. Root is already in `GestureHandlerRootView` (`mobile/app/_layout.tsx:114-120`). Use RN/FlashList horizontal paging plus existing Reanimated/Gesture Handler; verify the app in Expo Go.

## 2. Target UX

- A single portrait page fills the reading area. Render a canonical 15-line page canvas, with the edition’s actual line data; do not invent/fill missing Quran lines. Page number is centered in the footer. Page chrome shows Juz’ at left and the page’s leading surah at right, with subtle inner/outer edge shading and page margin.
- Horizontal page snapping; **right-to-left swipe advances** (next page), left-to-right goes back. Keep this explicit in gesture math rather than relying on platform RTL layout direction. Animate neighboring pages with flat translation, a moving shadow/edge highlight, and slight perspective/curl-lite using Reanimated.
- Two animation options:
  1. **Flat pager + shadow/curl-lite (recommended):** horizontal FlashList/FlatList `pagingEnabled` or `snapToInterval`, with Reanimated translation and an edge shadow. Natural and performant; Expo Go-compatible using installed dependencies.
  2. **True page curl:** mesh/3D deformation and backside rendering. A convincing, interactive curl likely needs a specialized renderer/native dependency and has more accessibility/performance risk; do not make it the baseline or add a custom native module for Expo Go.
- Put the existing `mobile/src/features/reader/SurahHeader.tsx` design into page content as typed `surahBanner` and `bismillah` lines only where a surah actually starts. Follow chapter metadata’s bismillah rule (not before Al-Fatiha or At-Tawbah). Keep the compact page header distinct from this ornamental in-text banner.
- Tap the page background to toggle header/footer controls; exclude word controls/sheets from the toggle hit target. Do not auto-hide when screen reader is enabled; honor reduce-motion and safe areas.
- Controls: page/surah/juz jump picker; page-number scrub/input; persistent resume-last-page; multiple named/user bookmarks distinct from resume. Juz targets resolve to their first verse/page using existing juz mappings.
- Keep light and dark page palettes. Map to existing `paper`/`classic` and `night` reading styles where possible; preserve easy/high-contrast options and contrast-safe text/edge treatment.
- Word tap/long-press opens existing word/ayah sheets. User word/ayah marks keep `useUserHighlights` identities and `markStyle`. Audio highlights continue; when playback reaches a verse on another page, auto-turn to that page unless the reader recently turned/jumped manually. Make “Play” explicitly resume follow mode.
- “Choose Mushaf” entry presents **Uthmani / Tajweed / IndoPak** tabs and cards with a tiny rendered page thumbnail, label, and availability. Don’t advertise an edition as exact until its page lines/fonts are verified (see §3).

## 3. Page and edition data model

```ts
type PageLine =
  | { type: 'verse'; lineNumber: number; words: MushafToken[] }
  | { type: 'surahBanner'; chapterId: number; nameArabic: string }
  | { type: 'bismillah'; chapterId: number; text: string };
type MushafPage = {
  editionId: string; pageNumber: number; juzNumber: number;
  leadingChapterId: number; lines: PageLine[]; verseKeys: string[];
};
```

- Use page endpoint data as the source of truth: `page -> ordered lines -> ordered words`, with word location/key, verse key/number, page and line numbers, script text, tajweed markup and audio metadata. Derive page header metadata from the first page verse and `useChapters()`; do not infer hizb from the current Verse type.
- Page starts may begin mid-ayah. Start with that page’s first returned word—never prepend the verse’s omitted opening text. Preserve verse identity for tap/highlight/audio. Add an ayah-end marker only if the page response includes that end marker; an ayah may continue to a following page.
- Surah banner and bismillah are layout records, not Quran words or synthetic ayah tokens. Insert only at true chapter boundaries. If API data does not give an authoritative page banner placement, derive it from first verse plus chapter metadata and test boundary cases.
- **What is actually supplied today:** Quran Foundation’s page endpoint, Uthmani text, word-level tajweed text, IndoPak spelling field, and standard page/line metadata are available in principle. Current backend query does not explicitly request line number; that must be fixed/verified. The mobile script selector already chooses Uthmani/Naskh/Imlaei/IndoPak fonts/text (`mobile/src/features/reader/script.ts:4-37`); tajweed is a rendering option (`mobile/src/features/reader/readerSettings.ts:14-20,27`), not an independent pagination dataset.
- **What is not established:** no current app/server edition ID, explicit Hafs riwaya selection, versioned page-line layout, or verified page-specific 1405/1421/1440/1441 font/art package. `text_indopak` alone does not prove IndoPak page division/15-line geometry. Do not label a card “Hafs Medina 1441” or claim edition fidelity from generic Uthmani text. Treat these edition names as product candidates pending licensed assets/data and validation. A Tajweed card may initially mean standard page geometry plus tajweed-colored word text, not a separate printed mushaf.

## 4. Performance and resilience

- Window the pager to current page ±1 (at most three page views). Use stable keys `editionId:pageNumber`; fetch/prefetch adjacent pages on settled page change. Cache current and neighbors, and cap/evict older page query entries rather than retaining all 604 payloads indefinitely. React Query’s current stale data policy is infinite; choose a bounded `gcTime`/LRU policy for page queries.
- `MushafPageLayoutProvider` currently receives all chapter lines and measures hidden word rows (`mobile/src/features/reader/MushafLines.tsx:191-291`). Scope layout/measurement to one page at a time (or the three-page window), cache widths by page + font + scale + width + tajweed, and avoid measuring offscreen page trees. Render only real words/lines, not 604 pages’ hidden measurement nodes.
- Make page fetches abortable, retryable, and page-local so an offline/error page does not blank the pager. Show a retry affordance while preserving the current page. Avoid whole-Quran eager fetch.
- Test on small/large phones, font scale, IndoPak line height, themes, reduced motion, and accessibility. A 15-line view plus three page payloads is bounded; images for chooser previews should be generated from small page data, not bundled full-resolution scans unless licensing and storage are resolved.

## 5. Phased implementation plan

| Phase | Shippable outcome and files | Jest coverage / risks |
|---|---|---|
| 1 — Book-feeling slice | Add `useVersesByPage` to `mobile/src/api/queries.ts`; adjust `server/src/content/routes.ts` fields if integration confirms missing line metadata. Add page grouping/canvas components in `mobile/src/features/reader/` reusing `mobile/src/features/reader/MushafLines.tsx`. Convert `mobile/src/features/reader/ReaderScreen.tsx` body to horizontal 3-page window; keep `/reader/:chapter` and map chapter/verse opening to a page. Add explicit RTL turn direction and page number. Keep current settings/sheets. | Extend `mobile/src/features/reader/__tests__/mushafLines.test.ts`; add page model/pager tests and `mobile/src/api/__tests__/queries.test.tsx`. Cover line ordering, first/last page, mid-ayah, page boundary, swipe direction, fetch errors, ±1 window. Risk: server currently omits `line_number`; phase blocks on response contract verification. |
| 2 — Book chrome and persistence | Add page header/footer, edge shading, background tap-to-toggle, and page-aware resume. Extend `mobile/src/state/readerPosition.ts` compatibly to store `pageNumber` + optional verse anchor while accepting legacy paths; update toolbar/bookmark behavior. Add page/surah/juz jump sheet/routes under `mobile/app/reader/`. | Test legacy resume migration, jumps/page mapping, tap targets/accessibility, chrome visibility. Risk: collision between background tap and word taps; preserve current bookmark meaning before adding collection semantics. |
| 3 — Follow-along and edition chooser | Replace vertical `mobile/src/features/reader/useAutoScroll.ts` in page mode with page-follow logic driven by player verse/page; add manual-turn pause and explicit resume-follow. Add Choose Mushaf route/screen, Uthmani/Tajweed/IndoPak tabs, data-backed thumbnails, availability labels, persisted edition preference. | Test audio transitions across page/surah, manual pause/resume, chooser state and unsupported edition behavior. Risk: current API has no verified edition/version metadata; default to one honest verified option until assets/data are approved. |
| 4 — Bookmarks, polish, validation | Add multi-bookmark model/UI separate from resume. Verify exact page headers/bismillah, contrast, book-turn shading, font measurement, and memory on device. Finalize theme mapping and page cache eviction. | Test add/remove/open bookmark, page-cache bounds, 604-page boundaries, script/theme regression, representative reference-page snapshots. Risk: exact Hafs/Medina edition fidelity needs authoritative licensed data and device visual QA. |

## 6. Product-owner questions (highest impact first)

1. Which exact edition/riwaya and source is the launch authority—may Phase 1 ship only the API’s verified standard Uthmani page layout, with other cards marked unavailable until licensed layouts are confirmed?
2. Is “15 lines” a strict 15 Quran-text lines on every page, and do the surah banner/bismillah occupy those line slots or additional page space?
3. Should “Tajweed” mean colored tajweed markup over the same page geometry, or a distinct Mushaf layout/edition?
4. Should bookmarks be multiple named places, while resume remains a separate single last-read location?
5. Should choosing a script/edition override the existing `mobile/src/features/reader/readerSettings.ts` script preference, or remain a separate edition choice with its own persisted setting?
