# Reader Follow-along Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Highlight the playing ayah and the word being recited, and make the reader match the Noor Reader mockup.

**Architecture:** The server builds the surah audio list from Quran Foundation's `verses/by_chapter?audio=` data, so every ayah arrives with its URL and normalised word timings. The app's audio engine exposes the playback position; the audio controller turns position plus timings into `currentWord`. The verse tile is restyled to the mockup, and its button row moves into an ayah-actions sheet opened from the ayah number.

**Tech Stack:** Server: Node, TypeScript, Fastify, zod, Vitest. App: Flutter, Riverpod, just_audio, scrollable_positioned_list, mocktail.

**Spec:** `docs/superpowers/specs/2026-11-08-reader-follow-along-design.md`

## Global Constraints

- Quran text and translations are passed through unchanged; only audio URL fields and the new `segments` field are produced by the server.
- Content cache TTL stays at most 7 days (existing `ContentCache`).
- Route `GET /v1/content/recitations/:id/chapters/:chapter` keeps its address, `page`/`per_page` params and response shape `{ audio_files: [...], pagination }`; each file gains `segments: [wordPosition, startMs, endMs][]`.
- Segments: integers, `wordPosition >= 1`, `0 <= startMs < endMs`, sorted by `startMs`; bad entries dropped, never guessed.
- Quran text never animates, blurs or glows; only the background behind a word or ayah fades (600 ms, `NoorMotion.highlight`), instant when effects are off (`effectsEnabledProvider`).
- Touch targets ≥ 44 px. Colours from `NoorColors`; playing ayah background white 4.5%, playing word box white 12%, idle ring `#6B6B6B`.
- Commits authored with `-c user.name=terrospark -c user.email=123837678+terrospark@users.noreply.github.com` and end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Flutter is at `~/development/flutter/bin/flutter`. Run app commands from `app/`, server commands from `server/`.

## Review Focus

- Reciter with no timings (segments missing or empty): ayah highlight still works, no word highlight, no errors. Test in Task 1 (server returns `segments: []`) and Task 3 (`currentWord` stays null).
- Seeking/repeat of the same ayah: `currentWord` resets when the ayah restarts, so the highlight doesn't stick on the last word. Test in Task 3.
- Pause: highlight stays on the current word while paused (no reset on pause). Test in Task 3.
- Surah with more than 50 ayahs (pagination): every page's files carry segments. Test in Task 1 (page 2 request maps the same way).
- Learner signed out ("Just read for now"): the ayah sheet hides memorization and done actions instead of failing. Test in Task 4.

---

### Task 1: Server — audio list with word timings

**Files:**
- Create: `server/src/content/recitationTimings.ts`
- Modify: `server/src/content/routes.ts` (the `proxy` helper and the `/recitations/:id/chapters/:chapter` route)
- Test: `server/test/content/recitationTimings.test.ts`, `server/test/content/routes.test.ts`

**Interfaces:**
- Produces: `normaliseSegments(raw: unknown): [number, number, number][]` and `versesToAudioFiles(body: unknown): { audio_files: { verse_key: string; url: string; segments: [number, number, number][] }[]; pagination: unknown }`.
- Produces (HTTP): the route response described in Global Constraints.

- [ ] **Step 1: Write failing unit tests** in `recitationTimings.test.ts`:
  - `normaliseSegments([[0,1,80,960],[1,2,970,1800]])` → `[[1,80,960],[2,970,1800]]` (4-tuple shape).
  - `normaliseSegments([[2,580,1409],[1,0,580]])` → `[[1,0,580],[2,580,1409]]` (3-tuple shape, sorted).
  - Drops `[0,0,10]` (position < 1), `[1,500,400]` (start ≥ end), `[1,-5,10]`, `['a',1,2]`, `[1,2]`; returns `[]` for `undefined`, `null`, `'x'`.
  - `versesToAudioFiles({ verses: [{ verse_key:'1:1', audio:{ url:'https://verses.quran.com/a.mp3', segments:[[0,1,0,500]] } }, { verse_key:'1:2' }], pagination:{ next_page:null } })` → one file `{ verse_key:'1:1', url:'https://verses.quran.com/a.mp3', segments:[[1,0,500]] }` and the pagination passed through.
  - A verse whose `audio` has a url but no `segments` maps to `segments: []`.
- [ ] **Step 2: Run** `npx vitest run test/content/recitationTimings.test.ts` — expected FAIL (module not found).
- [ ] **Step 3: Implement** both functions in `recitationTimings.ts`. A tuple of length 4 is `[index, position, start, end]`, length 3 is `[position, start, end]`; anything else is dropped.
- [ ] **Step 4: Run** the same command — expected PASS.
- [ ] **Step 5: Update route tests** in `routes.test.ts`:
  - Replace `'makes recitation audio file URLs absolute and keeps absolute ones'` with a test whose upstream returns `{ verses: [{ verse_key:'1:1', audio:{ url:'Alafasy/mp3/001001.mp3', segments:[[0,1,0,500]] } }, { verse_key:'1:2', audio:{ url:'https://cdn.example/001002.mp3', segments:[] } }], pagination:{...} }` and asserts `audio_files[0]` equals `{ verse_key:'1:1', url:'https://verses.quran.com/Alafasy/mp3/001001.mp3', segments:[[1,0,500]] }` and `audio_files[1].url === 'https://cdn.example/001002.mp3'`.
  - New test `'requests verses by chapter with audio for the reciter'`: `GET /v1/content/recitations/7/chapters/2?page=2&per_page=50` makes one upstream call whose path ends `/verses/by_chapter/2` and whose query has `audio=7`, `page=2`, `per_page=50`, `words=false`, `fields=verse_key`.
- [ ] **Step 6: Run** `npx vitest run test/content/routes.test.ts` — expected FAIL on both.
- [ ] **Step 7: Implement.** Give `proxy` an optional last parameter `transform: (body: unknown) => unknown = (b) => b`, applied after `resolveAudioUrls` inside the cache loader (so the cached value is the transformed one). Point the route at `/verses/by_chapter/${chapter}` with the query above and `versesToAudioFiles` as the transform.
- [ ] **Step 8: Run** `npm test && npm run typecheck && npm run lint` — expected all green.
- [ ] **Step 9: Commit** `feat(server): surah audio list carries word timings`.

### Task 2: App — timings model and `wordAt`

**Files:**
- Modify: `app/lib/features/reader/domain/models.dart` (`AyahAudio`)
- Create: `app/lib/features/audio/domain/word_timing.dart`
- Test: `app/test/word_timing_test.dart`

**Interfaces:**
- Produces: `class WordSegment { const WordSegment({required int position, required Duration start, required Duration end}); }` and `int? wordAt(List<WordSegment> segments, Duration position)` in `word_timing.dart`.
- Produces: `AyahAudio({required String verseKey, required String url, List<WordSegment> segments = const []})`; `AyahAudio.fromJson` reads `segments`.

- [ ] **Step 1: Write failing tests** in `word_timing_test.dart` with segments `[(1, 0–500ms), (2, 600–900ms), (3, 900–1500ms)]`:
  - `wordAt(segs, 0ms) == 1`, `wordAt(segs, 499ms) == 1`, `wordAt(segs, 550ms) == 1` (gap keeps earlier word), `wordAt(segs, 900ms) == 3`, `wordAt(segs, 5s) == 3`, `wordAt([], 1s) == null`.
  - Segments starting at 80 ms: `wordAt(segs80, 10ms) == null` (before first word).
  - `AyahAudio.fromJson({'verse_key':'1:2','url':'u','segments':[[1,80,960],[2,970,1800]]}).segments` has 2 entries, first `position 1, start 80ms, end 960ms`.
  - `AyahAudio.fromJson` with `segments` missing, `null`, or containing `[1,'x',3]` / `[1,2]` yields only the valid entries (empty for missing/null).
- [ ] **Step 2: Run** `flutter test test/word_timing_test.dart` — expected FAIL (missing file).
- [ ] **Step 3: Implement** `WordSegment`, `wordAt` (last segment whose `start <= position`; segments assumed sorted) and the `AyahAudio` field and parsing.
- [ ] **Step 4: Run** the test — expected PASS. Run `flutter analyze` — no issues.
- [ ] **Step 5: Commit** `feat(app): parse word timings for ayah audio`.

### Task 3: App — position stream and `currentWord`

**Files:**
- Modify: `app/lib/features/audio/data/audio_engine.dart`, `app/lib/features/audio/domain/audio_controller.dart`, `app/test/helpers/fakes.dart`
- Test: `app/test/audio_controller_test.dart`

**Interfaces:**
- Consumes: `WordSegment`, `wordAt`, `AyahAudio.segments` (Task 2).
- Produces: `AudioEngine.position` → `Stream<Duration>` (`JustAudioEngine` returns `_player.positionStream`); `AudioState.currentWord` → `int?`; `AudioState.copyWith(..., int? currentWord, bool clearWord = false)`.
- Produces (test helper): `FakeAudioEngine.emitPosition(Duration d) → Future<void>`; `FakeContentRepository.chapterAudio` gives each ayah segments `[(1, 0–500ms), (2, 500–1000ms)]`.

- [ ] **Step 1: Update fakes.** Add the position `StreamController<Duration>.broadcast()` and `emitPosition` (adds, then awaits two zero delays like `finishTrack`), and the segments above in `FakeContentRepository.chapterAudio`.
- [ ] **Step 2: Write failing tests** in `audio_controller_test.dart`:
  - `'tracks the word being recited'`: `playChapter(1)`, `emitPosition(100ms)` → `currentWord == 1`; `emitPosition(700ms)` → `2`.
  - `'resets the word when the ayah changes'`: after word 2, `finishTrack()` → `currentVerseKey == '1:2'` and `currentWord == null`.
  - `'resets the word when a repeated ayah restarts'`: `playChapter(1, fromVerseKey:'1:1', toVerseKey:'1:1', repeatEach:2)`, `emitPosition(700ms)`, `finishTrack()` → `currentWord == null`.
  - `'keeps the word while paused'`: word 2, `pause()` → `currentWord == 2`.
  - `'clears the word on stop'`: word 1, `stop()` → `currentWord == null`.
  - `'no timings means no word'`: override `contentRepositoryProvider` with a repository returning ayahs with `segments: []`; after `emitPosition(100ms)` → `currentWord == null`.
- [ ] **Step 3: Run** `flutter test test/audio_controller_test.dart` — expected FAIL.
- [ ] **Step 4: Implement.** In `build()`, subscribe to `_engine.position` (cancel on dispose); on each position, when there is a plan and status is playing or paused, compute `wordAt(items[plan.index].segments, pos)` and set state only when it differs. `_playCurrent` clears the word before loading; `stop()` clears it. Errors on the position stream are ignored (`onError: (_) {}`).
- [ ] **Step 5: Run** `flutter test` (all) — expected PASS; `flutter analyze` — no issues.
- [ ] **Step 6: Commit** `feat(app): follow the recited word in the audio controller`.

### Task 4: App — ayah block and ayah-actions sheet

**Files:**
- Create: `app/lib/features/reader/ui/ayah_actions_sheet.dart`
- Modify: `app/lib/features/reader/ui/verse_tile.dart` (remove `_Actions`, `_HifzStatusButton`, the `trailingActions` parameter; restyle `_AyahMarker`, `_WordCell`, translation)
- Test: `app/test/reader_noor_test.dart`, `app/test/daily_portion_slice_test.dart`

**Interfaces:**
- Consumes: `AudioState.currentWord`, `currentVerseKey` (Task 3).
- Produces: `Future<void> showAyahActions(BuildContext context, Verse verse)` in `ayah_actions_sheet.dart`. Sheet items, in order, with these exact labels: `Play from here`, `Repeat this ayah`, `Memorization: <status label>` (only when `activeLearnerProvider` is non-null; tapping cycles status as `_HifzStatusButton` did), `Mark done` / `Done` (only when the ayah is in today's daily portion; same lookup as the old `_Actions`). Title `Ayah c:v`.
- Produces (verse tile): ring is a `Semantics(button: true, label: 'Ayah n, actions')` with 44 px hit area opening the sheet; daily portion check beside the ring has tooltip `Mark ayah done` (outline, `NoorColors.grey`) or `Done` (filled, `NoorColors.sky`).

- [ ] **Step 1: Update and add widget tests.**
  - In `reader_noor_test.dart`: the existing `'Mark ayah done'` flows still pass using the daily portion check (tooltip unchanged).
  - New `'ayah block has no action row'`: `find.byTooltip('Play from this ayah')` and `find.byTooltip('Repeat this ayah')` find nothing.
  - New `'ayah number opens the actions sheet'`: tap `find.bySemanticsLabel('Ayah 1, actions')` → finds texts `Ayah 1:1`, `Play from here`, `Repeat this ayah`; tapping `Play from here` loads `https://audio.test/7/1/1.mp3` in the fake engine.
  - New `'signed-out sheet hides learner actions'`: with no active learner, the sheet has no `Memorization:` text and no `Mark done`.
  - New `'playing word is highlighted'`: play chapter 1, `emitPosition(700ms)` → the word-2 cell's decoration colour is `NoorColors.white.withValues(alpha: 0.12)` (find via `Key('word-1:1:2')` on the cell container); word 1 is transparent.
- [ ] **Step 2: Run** `flutter test test/reader_noor_test.dart test/daily_portion_slice_test.dart` — expected FAIL on the new tests.
- [ ] **Step 3: Implement** the sheet and the verse tile per spec §5.2–5.4: word box `Key('word-${location}')` with 12 px radius, Arabic 27 px × `fontScale`, meaning Inter 12.5 px; ring 30 px, white when the ayah plays else `#6B6B6B`; tile background white 4.5% when playing; translation Inter 14.5 px `#E6E6E6` followed by ` (n)` in `#8F8F8F`; 1 px `#262626` divider; fades use `NoorMotion.highlight` when `effectsEnabledProvider` is true, `Duration.zero` otherwise.
- [ ] **Step 4: Run** `flutter test` (all) and `flutter analyze` — expected PASS, no issues.
- [ ] **Step 5: Commit** `feat(app): mockup ayah layout with word highlight and ayah actions sheet`.

### Task 5: App — reader header, PillBar and auto-scroll

**Files:**
- Modify: `app/lib/features/reader/ui/reader_screen.dart`
- Test: `app/test/reader_noor_test.dart`

**Interfaces:**
- Consumes: `currentVerseKey` (Task 3), `VerseTile` (Task 4).

- [ ] **Step 1: Write failing widget tests:**
  - `'header shows the surah name in the mockup style'`: finds text `'سُورَةُ ${nameArabic}'` for the fake chapter; finds tooltips `Mushaf page` and `Close`.
  - `'list follows the playing ayah'`: open a fake chapter with 4 ayahs in a 400 px tall viewport, play, `finishTrack()` three times → the tile for `1:4` is visible (`findsOneWidget` after `pumpAndSettle`).
  - `'manual scroll pauses following'`: drag the list, then `finishTrack()` within 4 s (use `tester.pump(const Duration(seconds: 1))`) → list offset unchanged; after advancing 4 s and another `finishTrack()` → the playing tile is visible.
- [ ] **Step 2: Run** `flutter test test/reader_noor_test.dart` — expected FAIL.
- [ ] **Step 3: Implement.**
  - Header per spec §5.1: Amiri Quran 24 px title `'سُورَةُ ${chapter.nameArabic}'`; Mushaf toggle and Close as 40 px outlined circles (`#333333` border); 1 px `#2A2A2A` bottom line. Keep the Audio options button only while audio is active.
  - `_VerseList` gets an `ItemScrollController`; a `ref.listen` on `currentVerseKey` scrolls (`scrollTo`, 400 ms, `alignment: 0.1`) to the playing ayah index (plus bismillah offset) unless the user scrolled within the last 4 s, tracked from `UserScrollNotification` via `NotificationListener`.
  - PillBar per spec §5.6: play button raised, white, with a `BoxShadow` glow (white 26%, blur 24) only when effects are on.
- [ ] **Step 4: Run** `flutter test` (all) and `flutter analyze` — expected PASS.
- [ ] **Step 5: Commit** `feat(app): reader header, pill bar glow and follow-the-recitation scroll`.

### Task 6: End-to-end check in the browser

**Files:** none in the repo (scratchpad Playwright script only).

- [ ] **Step 1:** Restart the API (`PORT=3001 npm run dev` in `server/`), rebuild the web preview with the same `--dart-define`s as before (`JARIYA_API_BASE_URL=http://localhost:8080`, `SUPABASE_URL=http://127.0.0.1:54321`, `SUPABASE_ANON_KEY=<local anon key>`), copying the repo `app/lib` into the preview copy except its web-only `main.dart`.
- [ ] **Step 2:** `curl` `/v1/content/recitations/7/chapters/1` with the test user's token — each of the 7 files has non-empty `segments`.
- [ ] **Step 3:** In Playwright: open Al-Fātiḥah, press play, screenshot at 2 s and 4 s — a different word is highlighted in each, in ayah 1; after ~8 s ayah 2 is highlighted. Tap ayah 2's number — the sheet shows `Ayah 1:2`.
- [ ] **Step 4:** Compare the reader screenshot with the Reader mockup frame; list any remaining visible differences in the final report (they go to part 3 if not covered by the spec).
