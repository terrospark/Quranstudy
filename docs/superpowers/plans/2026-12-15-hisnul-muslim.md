# Hisnul Muslim on Today Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The whole of *Ḥiṣn al-Muslim* (132 chapters) in the Expo app, opened from a small card on Today that suggests the right chapter for the time of day, with transliteration, a tap counter, and Quran passages drawn from the Mushaf.

**Architecture:** A build script turns a hisnmuslim.com snapshot plus two hand-checked files (Quran mapping, count overrides) into one generated TS module bundled with the app (0 new assets). Pure functions decide the suggestion, visible items and counter state; a device-only zustand store keeps progress and favourites. Two expo-router screens and one Today card (RN + SwiftUI host) render it.

**Tech Stack:** Expo / React Native, expo-router, zustand + AsyncStorage persist, TanStack Query (`useVerseRange`), jest-expo, `tsx` from `../server/node_modules/.bin/tsx` for the script, `shared/strings` generator.

**Spec:** `docs/superpowers/specs/2026-12-15-hisnul-muslim-design.md` (read it first; this plan argues from it).

## Global Constraints

- Quran Arabic is never typed, pasted or bundled: a `quran` part holds only `chapter, from, to, fromWord?, toWord?`. Drawn only with `MushafAyah` (`mobile/src/features/teacher/MushafAyah.tsx`) from `useVerseRange` (`mobile/src/api/queries.ts:140`). Meaning only from QF translation 20. Loading/error state, never fallback text.
- Only the book's own `﴿…﴾` count as Quran. Unmarked Quranic wording in a du'a stays `text`.
- Du'a Arabic face: `AR` (`'ScheherazadeNew'`) with `lineHeight: arLine(fontSize)` from `mobile/src/features/grammar/arabicFace.ts`. Never the Mushaf font for du'a text, never the system font.
- Transliteration: source `AA` → `ʿ`, nothing else changed. Quran transliteration only from QF word `transliteration.text`.
- Book's words win over `REPEAT`; every override carries a justification found in the source text.
- No new asset files (EAS OTA blocked at 1,000 assets). No new dependencies.
- No guilt mechanics (no streaks, red badges, "missed"). Progress, favourites, lastOpened stay on the device, never sent anywhere.
- The card sits directly under the portion hero; it must not push "Start reading" below the fold (one-line card).
- UI strings only via `shared/strings/*.json` + `cd shared && npm run gen` (ADR 0003); no hex values, use theme tokens (`useJariya()`).
- Use `CONTEXT.md` vocabulary (Learner, ayah, surah). Commits: `feat(adhkar): …`, `test(adhkar): …`, `docs(adhkar): …`, ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- No OTA, EAS build or server deploy in this plan.

## Review Focus

1. **No prayer times** (location never set, or `usePrayerData` throws/returns nothing): the card still shows, suggesting the last opened chapter or the whole book. → Task 2 test `suggests the book when times are missing`.
2. **Day changes while a chapter is open** (after Isha past midnight): taps keep counting into the session's own key until the screen is reopened; reopening next day starts fresh. → Task 3 test `key is fixed for the session`.
3. **Chapter opened from the book, not the card** (no slot): chapter 27 shows all items; 25:5 shows its default count 1 (the book's text tells the Learner about 3). → Task 2 tests `no slot shows every item`, `time-dependent count without slot`.
4. **Quran part offline**: the panel shows a loading then error state with retry, and the du'a text around it still renders. → Task 6 test `quran part error shows retry, no text`.
5. **Arabic or Hausa interface**: Arabic interface shows no English meaning and the card reads right to left; Hausa interface shows the English meaning (no Hausa source). → Task 4 test `ar interface`, Task 6 tests `ar interface hides English meaning`, `ha interface shows English meaning`.

---

### Task 0: Worktree ready

- [ ] **Step 1:** `cd ~/Documents/Jariya/Quranstudy-wt-hisn && git status` shows branch `feat/hisnul-muslim`, clean, HEAD at or after `821f148d`.
- [ ] **Step 2:** `cd mobile && npm ci && cd ../shared && npm ci` (worktree has no `node_modules`). `ls ../server/node_modules/.bin/tsx` exists; if not, `cd ../server && npm ci`.
- [ ] **Step 3:** Copy the snapshot somewhere durable outside the repo: `mkdir -p ~/Documents/Jariya/data/hisnmuslim-2026-12-15 && cp /tmp/claude-1000/s/493372637660/scratchpad/hisn-api/*.json ~/Documents/Jariya/data/hisnmuslim-2026-12-15/`. If the scratchpad copy is gone, refetch `https://www.hisnmuslim.com/api/en/husn_en.json` and `/api/en/{id}.json` for every id in it. Expected: 133 files (index + 132 chapters). Never commit these.

### Task 1: Data pipeline, ADR and credits

**Files:**
- Create: `mobile/src/features/adhkar/types.ts`
- Create: `mobile/scripts/hisn/transform.ts` (pure functions), `mobile/src/features/adhkar/arabicFold.ts` (`normaliseForCompare`, shared with search in Task 5; the script imports it from here)
- Create: `mobile/scripts/hisn/quran-map.json`, `mobile/scripts/hisn/count-overrides.json`, `mobile/scripts/hisn/count-reviewed.json`
- Create: `mobile/scripts/build-hisn.ts`; add `"gen:hisn": "../server/node_modules/.bin/tsx scripts/build-hisn.ts"` to `mobile/package.json`
- Create (generated, committed): `mobile/src/features/adhkar/hisn.generated.ts`
- Create: `docs/adr/0023-bundled-adhkar.md`; Modify: `docs/CREDITS.md`, then `node mobile/scripts/gen-content.mjs` (regenerates `CREDITS_MD`)
- Test: `mobile/src/features/adhkar/__tests__/transform.test.ts`, `mobile/src/features/adhkar/__tests__/hisnData.test.ts`

**Interfaces — Produces** (`types.ts`):
```ts
export type PrayerSlot = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type AdhkarSlot = 'morning' | 'evening' | PrayerSlot;
export type HisnPart =
  | { kind: 'text'; ar: string; en: string; translit: string | null }
  | { kind: 'quran'; chapter: number; from: number; to: number; fromWord?: number; toWord?: number }
  | { kind: 'read'; surahs: number[] }; // item only names surahs to read (28:12)
export type HisnCount = number | number[]; // number[] = steps, e.g. [33, 33, 34]
export interface HisnItem {
  id: number;                 // hisnmuslim item ID
  count: HisnCount;
  countBySlot?: Partial<Record<AdhkarSlot, HisnCount>>; // 25:5 → { fajr: 3, maghrib: 3 }
  slots?: ('morning' | 'evening')[]; // only for chapter 27's morning-/evening-only items
  parts: HisnPart[];
}
export interface HisnChapter { id: number; book: number; titleAr: string; titleEn: string; items: HisnItem[] }
```
`hisn.generated.ts` exports `HISN: readonly HisnChapter[]` (book order) and `HISN_SOURCE: { fetched: string; sha256: string; quranVerified: boolean }`, with header `// Generated by mobile/scripts/build-hisn.ts — do not edit.`

`transform.ts` exports: `cleanText(s: string): string` (strip BOM, control chars incl. raw newlines → space, collapse whitespace, trim); `fixTranslit(s: string | null): string | null` (`AA` → `ʿ` only; empty → null); `stripWrappingQuotes(s: string): string` (removes `((`/`))` only when they wrap the whole string); `quranSpans(ar: string): string[]` (contents of each `﴿…﴾`); `arabicFold.ts` exports `normaliseForCompare(s: string): string` (drop harakat/tatweel/punctuation/spaces, fold أإآٱ→ا, ى→ي, ة→ه; internal only, never displayed); `countHints(en: string): number[]` (numbers stated in the English: "once", "twice", "three times", "seven times", "ten times", "100 times", "33 times"…).

- [ ] **Step 1: Write failing transform tests** in `transform.test.ts`:
  - `cleanText('﻿ a\nb \u0007')` → `'a b'`; ch126-style title with `\n` → single line.
  - `fixTranslit('AAala')` → `'ʿala'`; `fixTranslit('Allahu akbar')` unchanged; `fixTranslit('')` → `null`.
  - `stripWrappingQuotes('((x))')` → `'x'`; `'a ((x)) b'` unchanged.
  - `quranSpans('قال ﴿ابة﴾ ثم ﴿جيم﴾')` → `['ابة', 'جيم']`.
  - `normaliseForCompare('إِنَّا')` === `normaliseForCompare('انا')`.
  - `countHints('Recite seven times')` → `[7]`; `'three times after Fajr'` → `[3]`; `'(once)'` → `[1]`.
- [ ] **Step 2:** `cd mobile && npx jest src/features/adhkar/__tests__/transform.test.ts` → FAIL (module missing). If jest does not pick up imports from `scripts/`, keep `transform.ts` under `scripts/hisn/` and import it by relative path; jest-expo resolves it.
- [ ] **Step 3:** Implement `types.ts` and `transform.ts`. Run the test → PASS.
- [ ] **Step 4: Write the Quran mapping** `quran-map.json`: object keyed `"<chapterId>:<itemId>"` → `HisnPart[]`, for exactly the 16 `﴿` items listed in the spec (27:1, 27:2, 28:1, 28:2, 28:3, 28:12, 1:4, 21:1, 25:5, 25:6, 26:1, 40:3, 95:1, 96:1, 117:1, 118:1 — chapter:**position in chapter**; resolve each to its item `ID` and key by ID). Text parts are cut from the source strings, never retyped: copy `ar`/`en`/`translit` slices out of the snapshot programmatically (a throwaway helper in the scratchpad is fine) and remove the English that translates the Quran portion. Fragments carry `fromWord`/`toWord` (QF word positions, `charType: 'word'` only): 21:1 → end of 23:14; 117:1 → end of 2:201; 118:1 → opening of 2:158; 95:1, 96:1 → 43:13 second half + 43:14. 28:12 → `{ kind: 'read', surahs: [32, 67] }`.
- [ ] **Step 5: Write `build-hisn.ts`**: `tsx scripts/build-hisn.ts <snapshotDir> [--verify-quran <apiBase>] [--report-counts]`. Reads index + chapter files (`cleanText` on every field), orders chapters by book number (audio filename suffix `_NNN`), builds items (`text` part with `fixTranslit`, `stripWrappingQuotes`), replaces mapped items with `quran-map.json` parts, applies `count-overrides.json` (`[{ "item": <ID>, "count": HisnCount, "countBySlot"?: …, "because": "<exact substring of the item's source en or ar>" }]`), tags 27's items with `slots` (evening-only item 27:23 → `['evening']`; 27:20, 27:21 → `['morning']`; again by position, stored by ID), writes `hisn.generated.ts` with `sha256` of the concatenated snapshot files and today's date. Fails (exit 1) if: any `﴿` remains in a text part; any mapped item's text parts are not substrings of the source; any override `because` is not found; any `countHints` hit is neither overridden nor in `count-reviewed.json` (`[{ "item": <ID>, "why": "…" }]` for hits where the stored count is right).
  - `--verify-quran http://127.0.0.1:3000` (local server `cd server && npm run dev`, needs QF credentials): for each `quran` part, fetches `/v1/content/chapters/{c}/verses?language=en&translations=20&page=…&per_page=50`, joins `text_imlaei` of the word span (`fromWord..toWord`, or all `charType: 'word'` words), and requires `normaliseForCompare` equal to the matching `﴿…﴾` span of the source item, in order. Any mismatch prints both normalised strings and exits 1. Success sets `quranVerified: true`. Imlaei text is compared in memory only and never written.
  - `--report-counts` prints every `countHints` hit with stored `REPEAT`, ID, and English, for Step 6.
- [ ] **Step 6: Counts.** Run `npm run gen:hisn -- ~/Documents/Jariya/data/hisnmuslim-2026-12-15 --report-counts`. Review every hit by reading the item: the 14 known mismatches include 27:9 (seven times, stored 1), 28:8 (`[33, 33, 34]`), 25:4 (`[33, 33, 33, 1]`), 25:5 (`count: 1, countBySlot: { fajr: 3, maghrib: 3 }`). Each goes in `count-overrides.json` with its `because`, or in `count-reviewed.json` with a reason. Never guess: if the text is ambiguous, keep the stored count and note it in `count-reviewed.json`.
- [ ] **Step 7: Generate with verification:** start the local server, then `npm run gen:hisn -- ~/Documents/Jariya/data/hisnmuslim-2026-12-15 --verify-quran http://127.0.0.1:3000`. Expected: exits 0, prints `132 chapters, <N> items, 16 quran items verified`. Fix the mapping until it does.
- [ ] **Step 8: Data tests** in `hisnData.test.ts` (on `HISN`):
  - `HISN.length === 132`; item total equals the snapshot's (pin the number the script printed); chapter ids unique; `book` strictly increasing.
  - `HISN_SOURCE.quranVerified === true`.
  - every text part: no `﴿`/`﴾`, `ar` non-empty, no `AA` in `translit`, no control chars.
  - every `quran` part: `1 ≤ chapter ≤ 114`, `1 ≤ from ≤ to ≤` ayah count (`VERSE_COUNTS` in `mobile/src/features/progress/quranIndex.ts`), `fromWord ≤ toWord` when both set.
  - every count ≥ 1 (each step ≥ 1); `countBySlot` keys are `AdhkarSlot`s.
  - exactly the 16 mapped items contain a `quran` or `read` part.
  - chapter 27 has exactly 1 `['evening']` item and 2 `['morning']` items.
  - overrides: item 27:9 count 7, 28:8 `[33, 33, 34]`, 25:5 `countBySlot.fajr === 3`.
  Run → PASS.
- [ ] **Step 9: ADR + credits.** `docs/adr/0023-bundled-adhkar.md` (follow 0022's format): bundled devotional Arabic that is not Quran is allowed; Quran inside it is only a verse reference verified against QF at build time; only the book's `﴿…﴾` count as Quran (owner, 2026-12-15); book's words win over stored counts; no audio this round. `docs/CREDITS.md`: Sa'id ibn Wahf al-Qahtani, *Ḥiṣn al-Muslim*; text, English and transliteration from hisnmuslim.com; dataset YousefAsalya/Islamic-Pro-azkar-API (MIT, commit `d793023e3b69c91674023f692425950c8ebbb64d`) with its MIT notice. Run `node mobile/scripts/gen-content.mjs`; `git diff mobile/src/features/account/content.ts` shows the new credits.
- [ ] **Step 10: Commit** (paths only): `git add mobile/src/features/adhkar mobile/scripts/hisn mobile/scripts/build-hisn.ts mobile/package.json docs/adr/0023-bundled-adhkar.md docs/CREDITS.md mobile/src/features/account/content.ts && git commit -m "feat(adhkar): bundle Hisnul Muslim text, Quran as verified references"`.

### Task 2: Pure logic — suggestion, visible items, counter

**Files:**
- Create: `mobile/src/features/adhkar/logic.ts`
- Test: `mobile/src/features/adhkar/__tests__/logic.test.ts`

**Interfaces:**
- Consumes: `HisnChapter`, `HisnItem`, `HisnCount`, `AdhkarSlot`, `PrayerSlot` (Task 1); `PrayerTimesByName` = `Record<'Fajr'|'Dhuhr'|'Asr'|'Maghrib'|'Isha', Date>` (`mobile/src/features/prayer/times.ts:30`).
- Produces:
```ts
export const AFTER_SALAH_MS = 15 * 60_000;
export const CH_AFTER_SALAH = 25, CH_MORNING_EVENING = 27, CH_SLEEP = 28; // hisnmuslim ids
export type SuggestionKind = 'afterSalah' | 'morning' | 'evening' | 'sleep' | 'last' | 'book';
export interface Suggestion { kind: SuggestionKind; chapterId: number | null; slot: AdhkarSlot | null }
export function suggestAdhkar(times: PrayerTimesByName | null, now: Date, lastOpened: number | null): Suggestion;
export function visibleItems(ch: HisnChapter, slot: AdhkarSlot | null): HisnItem[];
export function stepsFor(item: HisnItem, slot: AdhkarSlot | null): number[];
export interface CounterState { step: number; steps: number; inStep: number; stepTarget: number; done: boolean }
export function counterState(steps: number[], taps: number): CounterState; // step is 1-based
export function chapterById(id: number): HisnChapter | undefined;
```

- [ ] **Step 1: Failing tests** (fixed times: Fajr 05:30, Dhuhr 12:15, Asr 15:30, Maghrib 18:00, Isha 19:20):
  - 05:30 → `{ kind:'afterSalah', chapterId:25, slot:'fajr' }`; 05:44:59 → still after salah; 05:45 → `{ kind:'morning', chapterId:27, slot:'morning' }`.
  - 12:00 → morning; 12:15 → afterSalah dhuhr; 12:30 → `last` with `lastOpened` 40 → chapterId 40; `lastOpened` null → `{ kind:'book', chapterId:null, slot:null }`; `lastOpened` 9999 (unknown) → book.
  - 15:45 → evening; 18:05 → afterSalah maghrib; 18:20 → evening; 19:40 → sleep (28); 02:00 → sleep; 05:29 → sleep.
  - `suggests the book when times are missing`: `times = null`, 08:00 → book (or last when lastOpened set).
  - `visibleItems` on 27: `'morning'` hides the evening-only item; `'evening'` hides both morning-only items; `no slot shows every item` (null → all).
  - `stepsFor`: count 3 → `[3]`; `[33,33,34]` → same; 25:5 with `'fajr'` → `[3]`, `'dhuhr'` → `[1]`; `time-dependent count without slot` → `[1]`.
  - `counterState([33,33,34], 0)` → step 1/3, inStep 0, target 33, not done; taps 33 → step 2, inStep 0; taps 100 → done; taps 101 → done (clamped). `counterState([1], 1)` → done.
- [ ] **Step 2:** `npx jest src/features/adhkar/__tests__/logic.test.ts` → FAIL.
- [ ] **Step 3:** Implement. Windows: after-salah `[t, t + 15 min)` for each prayer wins over everything; then `[Fajr, Dhuhr)` morning, `[Asr, Isha)` evening, `[Isha, ∞)` and `[00:00, Fajr)` sleep, `[Dhuhr, Asr)` last/book. Slot name = lower-case prayer name.
- [ ] **Step 4:** Run → PASS. **Step 5: Commit** `feat(adhkar): suggestion and counter logic`.

### Task 3: Device-only store

**Files:**
- Create: `mobile/src/state/adhkar.ts` (pattern: `mobile/src/state/tips.ts`)
- Test: `mobile/src/state/__tests__/adhkar.test.ts` (or the folder existing state tests use)

**Interfaces — Produces:**
```ts
export function localDay(now: Date): string; // 'YYYY-MM-DD' in device local time
export function progressKey(day: string, chapterId: number, slot: AdhkarSlot | null): string; // '2026-12-15:27:morning', '2026-12-15:40'
interface AdhkarState {
  favourites: number[]; lastOpened: number | null; showTranslit: boolean;
  progress: Record<string, Record<number, number>>; // key → itemId → taps
  tap(key: string, itemId: number): void;
  resetChapter(key: string): void;
  toggleFavourite(chapterId: number): void;
  opened(chapterId: number): void;
  setShowTranslit(v: boolean): void;
}
export const useAdhkar; // persist name 'jariya.adhkar', version 1, AsyncStorage
export function dropOldProgress(progress: AdhkarState['progress'], today: string): AdhkarState['progress'];
```

- [ ] **Step 1: Failing tests:** `progressKey` formats above; `tap` twice → 2; `resetChapter` clears only that key; `toggleFavourite` adds then removes; `opened(40)` sets `lastOpened`; `showTranslit` defaults `true`; `dropOldProgress` keeps only keys starting `today + ':'`; persisted state merged on rehydrate drops yesterday's keys (use the `merge`/`onRehydrateStorage` path); `key is fixed for the session`: the key a screen computed at 23:59 still receives taps after `jest.setSystemTime` to 00:01 (the store never recomputes keys; screens compute once on mount).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. **Step 5: Commit** `feat(adhkar): device-only adhkar progress store`.

### Task 4: Strings and the Today card

**Files:**
- Modify: `shared/strings/en.json` (+ `ar.json`, `ha.json` following how existing keys are handled; `npm run check` decides), run `cd shared && npm run gen`
- Modify: `mobile/src/copy.ts` (shaped entries for parameterised strings)
- Create: `mobile/src/features/adhkar/useAdhkarCard.ts`, `mobile/src/features/adhkar/AdhkarCard.tsx`
- Modify: `mobile/src/screens/today/cards.tsx` (add `AdhkarSwift`, pattern `RootOfTheDaySwift` in the same file), `mobile/src/screens/today/TodaySwift.tsx`, `mobile/app/(tabs)/today.tsx`
- Test: `mobile/src/features/adhkar/__tests__/AdhkarCard.test.tsx`

**Strings** (one nested `adhkar` group; exact English): `bookTitle` "Fortress of the Muslim", `bookTitleAr` "حصن المسلم" (Arabic UI string, not Quran), `morning` "Morning adhkar", `evening` "Evening adhkar", `afterSalah` "After salah", `sleep` "Before sleep", `progress` "{done} of {total}", `slotDone` "{name} done", `chapters` "{n} chapters", `search` "Search chapters", `favourites` "Favourites", `items` "{n, plural, one {# dhikr} other {# adhkar}}", `translitShow` "Show transliteration", `translitHide` "Hide transliteration", `counterLabel` "{left} left, tap to count", `counterDone` "Done", `step` "Step {step} of {steps}", `next` "Next", `reset` "Start again", `quranLabel` "Quran · {key}", `wholeAyahMeaning` "Meaning of the whole ayah ({key})", `read` "Read {surah}", `quranError` "Couldn't load this ayah", `retry` reuse existing retry string if one exists, `favouriteAdd` "Add to favourites", `favouriteRemove` "Remove from favourites", `ofN` "{n} of {total}".

**Interfaces:**
- Consumes: `suggestAdhkar`, `visibleItems`, `stepsFor`, `counterState`, `chapterById` (Task 2); `useAdhkar`, `progressKey`, `localDay` (Task 3); `usePrayerData()` (`mobile/src/features/prayer/usePrayerData.ts:59`, `times`, `now`).
- Produces: `useAdhkarCard(): { line: string; title: string; done: boolean; a11yLabel: string; open(): void; openBook(): void }`; `open()` → `router.push({ pathname: '/adhkar/[id]', params: { id, slot } })` or `/adhkar` for `book`; `AdhkarCard` (RN), `AdhkarSwift` (SwiftUI host).

- [ ] **Step 1: Failing tests** (mock `usePrayerData` and `expo-router`): at 08:00 renders "Morning adhkar · 0 of <morning count>"; after tapping every morning item in the store → "Morning adhkar done" with a check, no other celebration; press → `router.push` with `{ id: '27', slot: 'morning' }`; times null and no lastOpened → "132 chapters", press → `/adhkar`; guest (no learner) still renders; `ar` interface: Arabic title first, RTL order.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Add strings, `npm run gen`, implement hook + card. The card is one row: Arabic `حصن المسلم` in `AR` face (`arLine` line height) beside the English title, a small eight-point star ornament (two 45°-rotated square `View`s in the accent token; no new asset), then the line and a chevron. Long press → `openBook()`. Place it directly after `PortionHero`/`GuestPortionHero` in `today.tsx` and after `PortionHeroSwift`/`GuestPortionHeroSwift` in `TodaySwift.tsx`.
- [ ] **Step 4:** Run the card test, then `npx jest src/features/today` (existing Today tests still pass) and `cd ../shared && npm run check && npm test` → PASS.
- [ ] **Step 5: Commit** `feat(adhkar): Fortress of the Muslim card on Today`.

### Task 5: Book screen `/adhkar`

**Files:**
- Create: `mobile/app/adhkar/index.tsx`, `mobile/src/features/adhkar/search.ts`; register `adhkar/index` and `adhkar/[id]` in `mobile/app/_layout.tsx` beside the other pushed screens
- Test: `mobile/src/features/adhkar/__tests__/search.test.ts`, `mobile/src/features/adhkar/__tests__/BookScreen.test.tsx`

**Interfaces — Produces:** `searchChapters(chapters: readonly HisnChapter[], query: string): HisnChapter[]` (case-insensitive substring on English; Arabic via `normaliseForCompare` from `arabicFold.ts` on both query and title, so harakat and spacing are ignored).

- [ ] **Step 1: Failing tests:** empty query → all 132 in book order; `'sleep'` finds chapter 28; Arabic title query without harakat finds its chapter; screen shows Favourites section only when favourites exist, then all chapters; row shows English title, Arabic title (AR face), item count; tapping a row pushes `/adhkar/[id]` with no slot.
- [ ] **Step 2:** FAIL. **Step 3:** Implement with `LargeTitle` and a `FlatList` (132 rows). **Step 4:** PASS. **Step 5: Commit** `feat(adhkar): book of chapters with search and favourites`.

### Task 6: Chapter screen `/adhkar/[id]`

**Files:**
- Create: `mobile/app/adhkar/[id].tsx`, `mobile/src/features/adhkar/DhikrPage.tsx`, `mobile/src/features/adhkar/QuranPart.tsx`, `mobile/src/features/adhkar/BeadCounter.tsx`
- Test: `mobile/src/features/adhkar/__tests__/QuranPart.test.tsx`, `mobile/src/features/adhkar/__tests__/ChapterScreen.test.tsx`

**Interfaces — Produces:** `QuranPart({ part }: { part: Extract<HisnPart, { kind: 'quran' }> })`; `BeadCounter({ steps, taps, onTap }: { steps: number[]; taps: number; onTap(): void })`; `DhikrPage({ item, slot, taps, onTap, showTranslit, showMeaning })`.

Look (owner asked for creative; stay inside theme tokens): each dhikr is a page of a printed book — paper surface, generous margins, Arabic centred at 26 pt in `AR` with `arLine(26)`, a thin ornamental rule, transliteration in italic muted ink, English meaning in the body face. Quran parts sit in a framed panel with the `quranLabel` caption and `MushafAyah` at size 28; the frame and label make Mushaf text unmistakable from du'a text. `BeadCounter`: a ring of beads below the text — one bead per count up to 33 (for larger counts or steps, the ring is the current step, 33 beads max, filled proportionally); each tap fills the next bead with `haptics.select()`, step complete `haptics.tick()`, dhikr complete `haptics.success()` then pages to the next dhikr after 400 ms (immediately, no animation, when reduce motion is on). Steps show `step` text. The whole lower half is the tap target; a11y role button, label `counterLabel` with the remaining count.

- [ ] **Step 1: Failing tests** (mock `useVerseRange`):
  - `QuranPart` whole ayah 2:255 → renders `mushaf-ayah-2:255` testID and the QF translation text; meaning label is not "whole ayah".
  - fragment `{ chapter: 2, from: 201, to: 201, fromWord: 5, toWord: 12 }` → `MushafAyah` receives a verse whose `words` are only positions 5..12 in order (end marker kept only if the span reaches the last word); caption `wholeAyahMeaning` with `2:201`.
  - Quran transliteration = QF words' `transliteration.text` of the drawn words, joined by spaces.
  - `quran part error shows retry, no text`: query error → `quranError` + retry button; no Arabic rendered in the panel; the item's `text` parts still render.
  - loading → spinner/skeleton, no text.
  - Chapter screen: opens at the first not-done dhikr; header "n of N", star toggles favourite; three taps on a count-3 item marks done and advances; `reset` clears; transliteration toggle hides/shows and persists via store; `opened(id)` called on mount; `slot` param `'morning'` on 27 shows the morning subset; `ar interface hides English meaning`; `ha interface shows English meaning`; `read` part renders a "Read" link to `/reader/32`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. Compute the progress key once on mount (`useState(() => progressKey(localDay(new Date()), id, slot))`). **Step 4:** PASS. **Step 5: Commit** `feat(adhkar): chapter pages with bead counter and Mushaf Quran panels`.

### Task 7: Verify on the whole branch

- [ ] **Step 1:** `cd mobile && npm run typecheck && npm run lint` → no errors.
- [ ] **Step 2:** `npx jest src/features/adhkar src/state src/features/today src/screens` → all pass (main's unrelated failures may exist elsewhere; report them, do not fix).
- [ ] **Step 3:** `cd ../shared && npm run check && npm test` → pass.
- [ ] **Step 4:** Asset count unchanged: `git diff --stat origin/main -- mobile/assets` is empty.
- [ ] **Step 5:** Grep guard: `grep -rn "﴿\|﴾" mobile/src` → no hits.
- [ ] **Step 6:** Run the app (`run` skill or `npx expo start` without `CI=1`) and look at: Today card at 3 times of day (temporarily override `now` in dev only, revert), chapter 27 morning, Ayat al-Kursi panel, a fragment (117), the 28:8 stepped counter, Arabic interface. Check no Arabic line is clipped at the top on iOS.
- [ ] **Step 7:** Hand the count-override list (`mobile/scripts/hisn/count-overrides.json` + `count-reviewed.json`) to the owner for a teacher's check, and update `~/.claude/skills/jariya/handoff.md`.
