# Quran Recite Engine (iOS) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace phone dictation in Memorize recitation and the hifz-test "recite" reveal with
Jariya's own on-device Quran model, so recitation tracking works the same on every iPhone and iPad,
offline, word by word, with gentle amber retries.

**Architecture:** A new local Expo module `jariya-recite` (Swift) captures the microphone at 16 kHz,
runs Whisper log-mel → the bundled `tajweed-v2` int8 ONNX model every 250 ms over the last 3 s, and
emits decoded sound symbols to JS. A pure TypeScript tracker compares the stable symbols against
per-word reference sounds generated offline (`tools/recite/`) and drives the existing `ReciteView`
hook. Audio never leaves native memory.

**Tech Stack:** Python 3 (generator, desktop simulation: quran-transcript, faster-whisper,
onnxruntime), Swift 5.9 + `onnxruntime-objc` pod, Expo Modules API, TypeScript/Jest (jest-expo),
EAS Build.

**Spec:** `docs/superpowers/specs/2026-12-06-quran-recite-engine-design.md` (read it first; this
plan argues from it).

## Global Constraints

- Hafs only: model input `riwaya` = 0. Model file `onnx/model-int8.onnx` from Hisnlabs/tajweed-v2
  at revision `b3b0503d32b4d9a8a0447880b4564fd3e9d69c15`, sha256
  `79cca1a2fc7ef81e325a3071a5f26cfec69203ef2c63177549065cdc1022c373`, Apache-2.0 (keep its licence
  and attribution next to it).
- Model input `mel` float32 `[1, 80, frames]`, even frame count ≤ 3000; output `logprobs`
  `[1, frames, 43]`, 50 frames/s, index 0 = blank, 1–42 = `config.json` `phonemes` (each a single
  Unicode code point, so symbol sequences are plain strings).
- Mel = faster-whisper 1.2.1 `FeatureExtractor(feature_size=80)` exactly; 0.4 s of zeros padded on
  each side of a window before the mel (as `inference.py`).
- CTC decode = `inference.py`: argmax per frame, collapse repeats, drop blanks; a symbol's `p` is
  `exp(logprob)` at the first frame of its run; its time is `(t + 0.5) * 20 ms − 400 ms` relative
  to the window start.
- Pinned versions: `quran-transcript==0.7.1`, `faster-whisper==1.2.1`, `Levenshtein==0.27.6`,
  `numpy==2.5.5`, desktop `onnxruntime==1.30.0` and pod `onnxruntime-objc` `1.30.0` (same runtime
  on desktop and phone).
- Privacy: audio only in native memory, only while listening, never written, logged or sent. JS
  receives symbols only. Dev-only logs may contain timings, never symbols or words.
- Reciting on the Memorize card changes no memorization status. Hifz test: a slip counts as
  `hinted` (→ `hard`).
- iOS ships first. Android is out of this plan: on Android `support` is `'unavailable'` until a
  separate Android plan lands (Jariya ships iOS only today).
- No new copy in code: strings go in `shared/strings/{en,ar,ha}.json`, then
  `node shared/scripts/strings.mjs`; new copy functions need fixtures in
  `mobile/src/test-utils/copyFixtures.ts`.
- Swift in `ios/` cannot be compiled on this Linux machine: portable Swift (no Apple frameworks) is
  tested in a `docker.io/library/swift:6.1` container via `podman`; everything else is verified by
  an EAS build.
- `.scratch/` is never committed. `eas init` / `eas build` may rewrite `mobile/app.json`; revert
  anything you did not mean to change.

## Review Focus

1. **A passage whose ayah word count differs from the reference** (e.g. a QF text update): the
   engine must refuse that passage (`support: 'unavailable'`) instead of tracking the wrong words.
   Test in Task 3 (`expectedForPassage` throws `ReferenceMismatch`) and Task 7 (hook → unavailable).
2. **Long silence or the learner stopping mid-word**: no word may go amber from silence or a cut-off
   half word. Tests in Task 4 (`no amber from a trailing partial word`, `silence emits nothing`).
3. **Interruption (phone call, Siri, another app takes audio) while listening**: listening stops,
   words already said stay said, the mic button shows "Start reciting" again. Test in Task 7.
4. **A passage starting at 1:1**: the basmalah is the first ayah there, so it must be tracked, not
   ignored as an opener. Test in Task 4.
5. **Restarting further back than the lookahead window** (learner starts the ayah again from its
   first word after 8 words): words stay said, no amber, tracking resumes at the cursor. Test in
   Task 4 (`ibtida from the ayah start`).

---

## File Structure

```
tools/recite/                      Python generator + desktop simulation (pinned, tested with pytest)
  requirements.txt
  NOTICE.md                        model + imam.py licences and attribution
  vendor/imam.py                   from Hisnlabs/tajweed-v2 (Apache-2.0), unmodified
  pipeline.py                      window/pad/mel/decode, the single source the Swift code mirrors
  fetch_model.py                   download + verify model, write module resources
  build_reference.py               reference sounds for all 114 surahs + openers, verified vs API
  make_fixtures.py                 mel/CTC parity fixtures + symbol-stream fixtures for Jest
  fixtures.json                    manifest of recorded cases (audio itself stays in .scratch)
  tests/test_reference.py, tests/test_pipeline.py
mobile/modules/jariya-recite/      new local Expo module (iOS now; Android later)
  expo-module.config.json, index.ts
  ios/JariyaRecite.podspec
  ios/Core/LogMel.swift            portable (Foundation only)
  ios/Core/CtcGreedy.swift         portable
  ios/ReciteListener.swift         AVAudioEngine capture, ring buffer, ORT runs
  ios/JariyaReciteModule.swift     Expo functions + events
  ios/Resources/                   tajweed-v2-int8.onnx, phonemes.json, mel_filters.f32,
                                   manifest.json, reference/000..114.json.deflate
  tests/parity/main.swift, tests/parity/run.sh   Linux parity test of Core/
mobile/src/native/jariyaRecite.ts  typed JS wrapper over the native module
mobile/src/features/recite/engine/
  types.ts, constants.ts, levenshtein.ts, reference.ts, tracker.ts
  __fixtures__/*.json              symbol streams from make_fixtures.py
  __tests__/reference.test.ts, tracker.test.ts, streams.test.ts
mobile/src/features/recite/useReciteSession.ts   rewritten on the engine
mobile/src/features/recite/reciteSupport.ts      answers from the engine
```

Removed: `mobile/src/features/recite/arabicMatch.ts` (+ test), `recognisesOnDevice` in
`mobile/modules/jariya-ui/ios/JariyaUIModule.swift` and `mobile/src/native/jariyaUI.ts`, the
`Speech` framework in `JariyaUI.podspec`, `needs-download` / `download` everywhere, strings
`reciteNeedsDownload`, `reciteDownload`.

---

### Task 1: Model, mel filters and reference sounds (generator)

**Files:**
- Create: `tools/recite/{requirements.txt,NOTICE.md,vendor/imam.py,pipeline.py,fetch_model.py,build_reference.py}`
- Create: `tools/recite/tests/test_reference.py`
- Create (generated, committed): `mobile/modules/jariya-recite/ios/Resources/{tajweed-v2-int8.onnx,phonemes.json,mel_filters.f32,manifest.json,reference/000.json.deflate … 114.json.deflate}`

**Interfaces:**
- Produces: reference file format, read by Task 3 after native inflation:
  `{"v":1,"chapter":N,"ayat":[[[mid, stop|null, start|null, joined|null], …word], …ayah]}`
  (`ayat[i]` = ayah i+1; `null` = same as `mid`; `joined` = first word when run on from the
  previous ayah, `null` for other words and for ayah 1). `000.json.deflate` =
  `{"v":1,"openers":{"istiadha":[mid, stop],"basmalah":[mid, stop]}}`.
  Files are raw DEFLATE (zlib `wbits=-15`) so iOS `NSData.decompressed(using: .zlib)` and Android
  `Inflater(true)` read them.
- Produces: `mel_filters.f32` = faster-whisper's `mel_filters` for 80 bins, float32 little-endian,
  row-major `[80][201]`; `phonemes.json` = the model's `phonemes` array; `manifest.json` =
  `{model_sha256, model_revision, reference_version: 1, quran_transcript: "0.7.1"}`.
- Produces: `pipeline.py` functions used by Task 2 and mirrored by Task 5:
  `pad(x) -> np.ndarray`, `log_mel(x) -> np.ndarray [80, frames]` (even frames),
  `ctc_greedy(logprobs, phonemes) -> list[tuple[str, float, float]]` (symbol, p, seconds from
  window start), `run_window(session, samples, window_start_ms) -> dict` (the event shape of
  Task 6), and constants `WINDOW_S = 3.0`, `HOP_MS = 250`, `MIN_WINDOW_S = 1.0`,
  `SILENCE_RMS = 0.005` (Swift uses the same values).

- [ ] **Step 1:** Set up `.scratch/recite-tools/venv` from `tools/recite/requirements.txt` (versions
  in Global Constraints, plus `pytest`, `requests`). Copy `imam.py` from
  `.scratch/recite-spike/model/` unchanged into `vendor/`; write `NOTICE.md` (model card URL,
  revision, Apache-2.0, base/teacher/phonetizer licences as listed in the spec).
- [ ] **Step 2: Write the failing tests** in `tests/test_reference.py`:
  - `test_fatiha_allah_forms`: forms for 1:1 word 3 (`ٱللَّهِ`) are mid `للَااهِ`, stop
    `للَااااه`, start `ءَللَااهِ`.
  - `test_joined_only_on_first_words`: in surah 112, `joined` is set only on word 1 of ayat 2–4
    and is `None` everywhere else.
  - `test_deflate_roundtrip`: `zlib.decompress(open(f).read(), -15)` parses and has `v == 1`.
  - `test_openers_present`: both openers have non-empty `mid` and `stop`; basmalah `mid` equals
    the concatenated `mid` forms of 1:1.
  - `test_word_counts_match_api` (marked `slow`): for every ayah, word count equals the API's
    `char_type_name == 'word'` count.
- [ ] **Step 3:** Run `pytest tools/recite/tests/test_reference.py -q` → FAIL (module missing).
- [ ] **Step 4: Implement `fetch_model.py`**: downloads `onnx/model-int8.onnx` and `config.json`
  at the pinned revision from huggingface.co, checks sha256, writes the onnx file, `phonemes.json`,
  `mel_filters.f32` (from `FeatureExtractor(feature_size=80).mel_filters`) and `manifest.json`;
  then loads the model with `onnxruntime==1.30.0` and runs one 1 s zero window as a smoke check.
- [ ] **Step 5: Implement `pipeline.py`** by mirroring `.scratch/recite-spike/model/inference.py`
  (`LEAD` padding, mel, decode) as the functions above; no per-call `InferenceSession`.
- [ ] **Step 6: Implement `build_reference.py`**: forms per word as in
  `.scratch/recite-spike/forms.py` (`mid` from the whole-ayah span; `stop` from
  `W[max(0,k-2):k+1]`; `start` from `W[k:k+3]`; `joined` = span of word 0 in
  `expected(prev_ayah_last_2_words + W[:3])`); isti'adha text
  `أَعُوذُ بِٱللَّهِ مِنَ ٱلشَّيْطَٰنِ ٱلرَّجِيمِ`, basmalah = 1:1. Verification: fetch
  `https://jariya-api.alameenfoundation.org/v1/content/pages/{1..604}/verses` (cache to
  `.scratch/recite-tools/pages/`, back off on HTTP 429), compare each word's
  `text.split(' ')[0]` with `Aya(s,a).get().uthmani.split(' ')`, and **exit non-zero listing every
  mismatching ayah**. Write one raw-deflate file per surah.
- [ ] **Step 7:** Run `python tools/recite/fetch_model.py && python tools/recite/build_reference.py`
  then `pytest tools/recite/tests -q -m "slow or not slow"` → PASS; report total Resources size
  (expect ≈ 22 MB model + ≤ 3 MB reference).
- [ ] **Step 8: Commit** `tools/recite` (not `.scratch`) and `mobile/modules/jariya-recite/ios/Resources`:
  `feat(recite): reference sounds generator, bundled tajweed-v2 model`.

### Task 2: Parity and symbol-stream fixtures

**Files:**
- Create: `tools/recite/{make_fixtures.py,fixtures.json}`, `tools/recite/tests/test_pipeline.py`
- Create (generated, committed): `mobile/modules/jariya-recite/tests/parity/{mel_in.f32,mel_out.f32,ctc_in.f32,ctc_out.json}`,
  `mobile/src/features/recite/engine/__fixtures__/<case>.json`

**Interfaces:**
- Consumes: `pipeline.py` (Task 1).
- Produces: stream fixture shape (read by Task 4):
  `{"case": str, "passage": {"chapter": N, "from": a, "to": b}, "events": [SymbolEvent…],
    "expect": {"said": "all" | number[], "retry": number[], "slips": number[]}}`
  where indices are flat word indices in the passage and `SymbolEvent` is the Task 6 event.
- Produces: parity files: `mel_in.f32` = 3.8 s deterministic synthetic signal (seeded sines +
  noise, 16 kHz float32), `mel_out.f32` = `log_mel(mel_in)` `[80][frames]` with frames in its
  file name or a 4-byte header (pick one, document it in `run.sh`); `ctc_in.f32` = model logprobs
  for one real window, `ctc_out.json` = `ctc_greedy` output.

- [ ] **Step 1:** Write `fixtures.json` cases (audio downloaded from everyayah.com into
  `.scratch/recite-tools/audio/`, never committed; only symbol streams are committed):
  `fatiha_alafasy`, `fatiha_husary`, `fatiha_minshawy` (1:1–7 correct); `ikhlas_husary` (112,
  correct, preceded by basmalah audio 001001 → opener ignored); `ikhlas_istiadha` (isti'adha +
  112); `skip_word` (a word cut out of 1:2); `wrong_ayah` (114:2 audio where 114:3 is expected);
  `restart_two_back` (1:2 words 1–3, then from word 2 again to the end); `restart_ayah_start`
  (1:6 to its end, then 1:6 again from its first word, then 1:7); `waqf_mid_ayah` (2:255 Alafasy,
  who pauses at its waqf marks); `noise_10db` (fatiha_husary + white noise at 10 dB SNR). Cut points
  are seconds, found once with a helper that prints decoded symbol times per word.
- [ ] **Step 2: Write failing `tests/test_pipeline.py`**: `test_even_frames`
  (`log_mel` of 1.01 s has an even frame count), `test_ctc_times` (a hand-built logprob array with
  symbol runs starting at frames 25 and 60 gives two symbols at 110 ms and 810 ms, i.e.
  `(t + 0.5)·20 − 400`), `test_stream_event_bounds` (every symbol's `tMs` lies within
  `[windowStartMs, windowEndMs]`).
- [ ] **Step 3:** Run `pytest tools/recite/tests/test_pipeline.py -q` → FAIL.
- [ ] **Step 4: Implement `make_fixtures.py`**: simulate the phone exactly: feed audio in 250 ms
  hops; once ≥ 1.0 s is buffered, run `run_window` on the last ≤ 3.0 s; skip windows whose RMS is
  below `SILENCE_RMS` (same constant as Task 6); append each event. Write the parity files and one
  stream fixture per case with its `expect` block.
- [ ] **Step 5:** Run the tests → PASS; run `python tools/recite/make_fixtures.py` → writes all
  cases, each under 300 KB.
- [ ] **Step 6: Commit** `test(recite): parity and symbol-stream fixtures`.

### Task 3: Reference loading and expected words (TS)

**Files:**
- Create: `mobile/src/features/recite/engine/{types.ts,reference.ts}`
- Test: `mobile/src/features/recite/engine/__tests__/reference.test.ts`

**Interfaces:**
- Consumes: reference JSON (Task 1); `RecitePassage` from `useRecitePassage.ts`.
- Produces (`types.ts`):
  `interface HeardSymbol { s: string; p: number; tMs: number }`
  `interface SymbolEvent { windowStartMs: number; windowEndMs: number; emittedMs: number; symbols: HeardSymbol[] }`
  `interface ExpectedWord { key: string; mid: string; stop: string; start: string; joined: string | null }`
  `interface Openers { istiadha: string[]; basmalah: string[] }`
- Produces (`reference.ts`):
  `parseSurahReference(json: string): SurahReference` (throws on `v !== 1`),
  `parseOpeners(json: string): Openers`,
  `expectedForPassage(passage: RecitePassage, refs: ReadonlyMap<number, SurahReference>): ExpectedWord[]`
  (one per passage word in order; `null` forms resolved to `mid` except `joined`; throws
  `class ReferenceMismatch extends Error { verseKey: string }` when an ayah's word count differs).

- [ ] **Step 1: Write failing tests**: `resolves null forms to mid`; `joined only on an ayah's first
  word after the first ayah`; `throws ReferenceMismatch naming the verse key` (passage ayah with
  one word more than the reference); `rejects an unknown version`. Use a tiny inline reference for
  surah 112, not the bundled files.
- [ ] **Step 2:** `cd mobile && npx jest src/features/recite/engine/__tests__/reference.test.ts` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Same command → PASS; `npm run typecheck` clean.
- [ ] **Step 5: Commit** `feat(recite): reference sounds for a passage`.

### Task 4: Tracker (TS, pure)

**Files:**
- Create: `mobile/src/features/recite/engine/{constants.ts,levenshtein.ts,tracker.ts}`
- Test: `mobile/src/features/recite/engine/__tests__/{tracker.test.ts,streams.test.ts}`

**Interfaces:**
- Consumes: `ExpectedWord`, `Openers`, `SymbolEvent` (Task 3); stream fixtures (Task 2).
- Produces:
  `type TrackedState = 'pending' | 'said' | 'helped'`
  `interface TrackerSnapshot { cursor: number; states: TrackedState[]; retry: boolean; slipped: boolean[]; lastSaidEndMs: number | null }`
  `interface Tracker { push(e: SymbolEvent): TrackerSnapshot; help(): TrackerSnapshot; snapshot(): TrackerSnapshot }`
  `createTracker(words: readonly ExpectedWord[], openers: Openers | null, opts?: { firstIsBasmalah?: boolean }): Tracker`
  (`retry` = the word at `cursor` is amber; restarting = making a new tracker.)
- `constants.ts` (starting values, tune against fixtures, keep names): `STABLE_LAG_MS = 300`,
  `PAUSE_MS = 350`, `MATCH_MAX_RATIO = 0.25`, `SKIP_LOOKAHEAD = 3`, `AHEAD_CREDIT = 3`,
  `IBTIDA_BACK = 12`, `RETRY_CONFIRM_EVENTS = 2`.

The algorithm (not determined by the signature):
1. **Stable stream.** Keep `heard` (symbols with times) and `committedTo` (ms). From each event,
   append symbols with `committedTo < tMs ≤ windowEndMs − STABLE_LAG_MS`, then advance
   `committedTo` to that bound. Silence windows simply produce no symbols.
2. **Segments.** A gap ≥ `PAUSE_MS` between consecutive heard symbols is a pause: the word before
   it may be in `stop` form, the word after it in `start` form; `mid` and `joined` are always allowed.
3. **Match.** `buffer` = heard symbols not yet consumed. A word matches when some allowed form `f`
   and prefix length `L ∈ [|f|−2, |f|+2]` give `levenshtein(buffer[0:L], f) ≤ MATCH_MAX_RATIO·|f|`
   (take the smallest distance, then the longest `L`). Only decide on a word when the buffer
   holds at least `|mid| + 2` symbols or ends in a pause; otherwise wait (no amber from half-said
   words).
4. **Order of checks at the cursor:** (a) openers, only while nothing is said, the cursor is 0 and
   not `firstIsBasmalah`: a matching opener is consumed silently; (b) the cursor word → `said`
   (and `slipped` if `retry` was shown), consume, then credit up to `AHEAD_CREDIT` following words
   already matched ahead (step c) as `said`; (c) skip: words `cursor+1 … cursor+SKIP_LOOKAHEAD`
   match → the cursor word goes `retry`, remember those matches as "ahead", consume; (d) ibtida:
   any already-said word in `cursor−IBTIDA_BACK … cursor−1` matches (allow `start`) → consume and
   keep matching the following said words silently until the buffer reaches the cursor; (e)
   otherwise a mismatch → `retry`, consume up to the next pause or `|mid|` symbols.
5. **Amber needs confirmation:** `retry` from (c) or (e) becomes visible only when the same
   decision is reached on `RETRY_CONFIRM_EVENTS` successive pushes; until then the snapshot shows
   no amber.
6. `help()` marks the cursor word `helped` (not slipped), clears `retry` and the "ahead" matches,
   advances.

- [ ] **Step 1: Write failing `tracker.test.ts`** with events synthesised from forms (helper
  `say(words, indices, {pauseAfter?})` building timed symbols 60 ms apart and the right
  `windowEndMs`): `says each word in order`; `stop form at a pause is not a mistake`;
  `start form after a pause is not a mistake`; `wrong word goes amber only after two pushes`;
  `amber then said right counts a slip`; `skipped word goes amber and waits`;
  `after a skip, saying the missing word credits up to 3 words already said`;
  `ibtida two words back changes nothing`; `ibtida from the ayah start` (8 words back);
  `istiadha and basmalah before word 1 are ignored`;
  `basmalah is tracked when the passage starts at 1:1` (`firstIsBasmalah: true`);
  `no amber from a trailing partial word`; `silence emits nothing`;
  `help shows the word as helped, not slipped`; `symbols inside the stable lag are not used yet`.
- [ ] **Step 2: Write failing `streams.test.ts`**: for each `__fixtures__/*.json`, build expected
  words from the bundled reference (`zlib.inflateRawSync` of
  `modules/jariya-recite/ios/Resources/reference/NNN.json.deflate`), replay all events, assert
  `expect.said`, `expect.retry` and `expect.slips`; `fatiha_*`, `ikhlas_*`, `restart_*`,
  `waqf_mid_ayah` and `noise_10db` must end with every word `said` and no slip.
- [ ] **Step 3:** `npx jest src/features/recite/engine` → FAIL.
- [ ] **Step 4:** Implement `levenshtein.ts` (`levenshtein(a: string, b: string): number`) and the
  tracker. Tune only the constants (not the rules) until the stream fixtures pass; record final
  values with a one-line reason each.
- [ ] **Step 5:** `npx jest src/features/recite/engine` → PASS; typecheck and lint clean.
- [ ] **Step 6: Commit** `feat(recite): word tracker with gentle retries`.

### Task 5: Portable Swift core (mel + CTC) with Linux parity test

**Files:**
- Create: `mobile/modules/jariya-recite/ios/Core/{LogMel.swift,CtcGreedy.swift}`
- Create: `mobile/modules/jariya-recite/tests/parity/{main.swift,run.sh}`

**Interfaces:**
- Consumes: parity files (Task 2), `mel_filters.f32` (Task 1).
- Produces:
  `struct LogMel { init(filters: [Float]); func compute(_ samples: [Float]) -> (values: [Float], frames: Int) }`
  (input already padded; output row-major `[80][frames]`, frames even);
  `struct CtcSymbol { let symbol: String; let p: Float; let ms: Double }`;
  `func ctcGreedy(_ logprobs: UnsafeBufferPointer<Float>, frames: Int, classes: Int, symbols: [String]) -> [CtcSymbol]`
  (`ms` relative to the padded window start minus 400, as Global Constraints).
- Foundation only (no Accelerate) so the same file compiles on Linux. Use a precomputed
  `[201][400]` cos/sin table for the 400-point DFT; read faster-whisper 1.2.1
  `feature_extractor.py` for the Hann window, centre reflect padding, dropped last frame and the
  `max − 8`, `(x + 4) / 4` scaling.

- [ ] **Step 1: Write `main.swift`** that reads the parity inputs, runs both functions and exits 1
  when `max |mel − expected| > 1e-3` or the CTC output differs from `ctc_out.json` (symbols equal,
  `p` within 1e-4, `ms` within 0.5); `run.sh` runs
  `podman run --rm -v "$REPO":/w -w /w docker.io/library/swift:6.1 sh -c 'swiftc -O ios/Core/*.swift tests/parity/main.swift -o /tmp/p && /tmp/p'`
  from the module folder.
- [ ] **Step 2:** `bash mobile/modules/jariya-recite/tests/parity/run.sh` → FAIL (no Core yet).
- [ ] **Step 3:** Implement both files.
- [ ] **Step 4:** Same command → PASS; it also prints mel time for the 3.8 s window (note it; the
  phone budget is ≤ 40 ms).
- [ ] **Step 5: Commit** `feat(recite): Swift log-mel and CTC decode with parity test`.

### Task 6: iOS native module and JS wrapper

**Files:**
- Create: `mobile/modules/jariya-recite/{expo-module.config.json,index.ts}`,
  `ios/JariyaRecite.podspec`, `ios/ReciteListener.swift`, `ios/JariyaReciteModule.swift`
- Create: `mobile/src/native/jariyaRecite.ts`; Test: `mobile/src/native/__tests__/jariyaRecite.test.ts`

**Interfaces:**
- Consumes: `LogMel`, `ctcGreedy` (Task 5); Resources (Task 1); `SymbolEvent` (Task 3).
- Produces (`jariyaRecite.ts`; all safe when the native module is absent, e.g. Expo Go or
  Android):
  `hasReciteEngine(): boolean`
  `prepareRecite(): Promise<boolean>` (loads the model once; false on any failure)
  `micPermission(): Promise<'granted' | 'denied' | 'undetermined'>`
  `requestMic(): Promise<'granted' | 'denied'>`
  `startListening(): Promise<void>` (rejects when the mic or model cannot start)
  `stopListening(): void`
  `loadReference(chapter: number): Promise<string>` (inflated JSON; 0 = openers)
  `onSymbols(fn: (e: SymbolEvent) => void): { remove(): void }`
  `onStopped(fn: (e: { reason: 'interrupted' | 'audio' | 'model' }) => void): { remove(): void }`
- Native behaviour: `expo-module.config.json` platforms `["apple"]`, module `JariyaReciteModule`;
  podspec iOS 16.4, Swift 5.9, `s.dependency 'onnxruntime-objc', '1.30.0'`,
  `s.resource_bundles = { 'JariyaRecite' => ['Resources/**/*'] }`. Audio session
  `.playAndRecord` / `.default` with `.defaultToSpeaker`, activated in `startListening` and
  deactivated with `.notifyOthersOnDeactivation` in `stopListening`. AVAudioEngine input tap →
  AVAudioConverter to 16 kHz mono Float32 → ring buffer of 4 s. A timer every 250 ms on a serial
  queue (skip a tick while the previous run is busy; skip windows < 1.0 s or with RMS <
  `SILENCE_RMS`, same value as Task 2) runs pad → mel → ORT (1 intra-op thread to start) → CTC and
  sends `onSymbols` with times on a sample-count clock (ms since start) and `emittedMs` from the
  same clock's wall time. Audio session interruption / media-services reset → stop and send
  `onStopped`. Nothing is written to disk; the ring buffer is zeroed on stop.

- [ ] **Step 1: Write failing `jariyaRecite.test.ts`** (mock `expo-modules-core`'s
  `requireOptionalNativeModule`): `without the native module every call is safe and reports
  unavailable` (`hasReciteEngine()` false, `prepareRecite()` resolves false, `startListening()`
  rejects); `onSymbols forwards events unchanged`; `loadReference passes the chapter through`.
- [ ] **Step 2:** `npx jest src/native/__tests__/jariyaRecite.test.ts` → FAIL.
- [ ] **Step 3:** Implement the wrapper and the Swift files.
- [ ] **Step 4:** Jest → PASS; `npm run typecheck`. Then run an EAS development build
  (`cd mobile && npx eas-cli build --profile development --platform ios`) → build succeeds
  (this is the only compile check for `ios/`). Note the build id.
- [ ] **Step 5: Commit** `feat(recite): iOS listener module`.

### Task 7: Hook and support on the engine

**Files:**
- Rewrite: `mobile/src/features/recite/useReciteSession.ts`, `mobile/src/features/recite/reciteSupport.ts`
- Modify: `mobile/src/features/hifzTest/HifzTestSession.tsx:43-58` (`useReciteReady`)
- Test: rewrite `mobile/src/features/recite/__tests__/{useReciteSession.test.tsx,reciteSupport.test.ts}`

**Interfaces:**
- Consumes: `jariyaRecite.ts` (Task 6), `createTracker` (Task 4), `expectedForPassage`,
  `parseSurahReference`, `parseOpeners` (Task 3).
- Produces (callers unchanged except as noted):
  `type ReciteWordState = 'hidden' | 'current' | 'retry' | 'said' | 'helped'`
  `ReciteView`: `support: 'checking' | 'ready' | 'unavailable' | 'denied'`; `words` items gain
  `slipped: boolean`; new `slips: number`; `download` removed; `listening`, `said`, `total`,
  `helped`, `complete`, `toggle`, `peek`, `restart` as today.
  `reciteSupport(): Promise<'ready' | 'unavailable'>` = iOS && `hasReciteEngine()` &&
  `await prepareRecite()`; `RECITE_LOCALE` removed.
- Behaviour kept from today's hook: let go of the mic the moment `active` is false or the app
  leaves `active`; permission denied → `'denied'`; a new passage resets everything; `restart`
  resets words and makes a new tracker. References load per chapter and are cached in memory for
  the session. In `__DEV__` only, log word latency (`emittedMs − lastSaidEndMs`) and a p90 every
  20 words; never log symbols or words.

- [ ] **Step 1: Write failing tests** (mock `../../native/jariyaRecite`): `ready when the engine
  loads`; `unavailable on Android`; `unavailable when the model fails to load`;
  `unavailable when the passage does not match the reference` (Review Focus 1);
  `denied when the microphone is refused`; `symbols turn words said`; `a confirmed mistake shows
  the current word as retry`; `slips count words that went amber`; `peek shows the word as helped`;
  `an interruption stops listening and keeps said words` (Review Focus 3);
  `stops listening when the screen goes inactive`; `restart hides every word again`.
- [ ] **Step 2:** `npx jest src/features/recite` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npx jest src/features/recite src/features/hifzTest src/features/methods` →
  PASS; typecheck clean.
- [ ] **Step 5: Commit** `feat(recite): recitation runs on Jariya's own listener`.

### Task 8: Amber, slips line, grading, removed download UI

**Files:**
- Modify: `mobile/src/features/recite/ReciteCard.tsx`, `mobile/src/features/recite/swift/ReciteCardSwift.tsx`,
  `mobile/src/features/hifzTest/HifzTestSession.tsx:185-200`, `mobile/src/features/hifzTest/grade.ts:43-54`
- Modify: `shared/strings/{en,ar,ha}.json`, `mobile/src/test-utils/copyFixtures.ts`
- Test: `mobile/src/features/recite/__tests__/recitecard.test.tsx`, `mobile/src/features/hifzTest/__tests__/grade.test.ts`

**Interfaces:**
- Consumes: `ReciteView` (Task 7).
- Produces: strings `reciteRetryWord` (en `"Word {n}, try again"`), `reciteSlips`
  (en `"{n, plural, one {# word needed a second try} other {# words needed a second try}}"`; ar
  with the zero/one/two/few/many/other forms like `reciteHelped`; ha like `reciteHelped`'s
  pattern), removed `reciteNeedsDownload`, `reciteDownload`. Flag ar/ha wording for a native
  speaker's check in the commit message.
- `talliesFromRecite`: `hinted: w.state === 'helped' || w.slipped`; `retry` counts as `missed`.

- [ ] **Step 1: Write failing tests**: recite card `a retry word shows amber with the try-again
  label`; `the summary lists slips beside the helped count`; `no download button exists`; grade
  `a slipped word grades the ayah hard`; `a retry word left unsaid is missed`.
- [ ] **Step 2:** Run those tests → FAIL.
- [ ] **Step 3:** Implement. Amber: use the theme's warm token if `palettes.ts` has one, else
  `#D4952B` (`theme/accents.ts`), checked ≥ 3:1 against the card background with
  `theme/contrast.ts` in light and dark. Run `node shared/scripts/strings.mjs`.
- [ ] **Step 4:** Tests PASS; `npm test`, typecheck, lint (only the existing
  `useReciteSession.ts` lint issues may remain, and the rewrite should clear them).
- [ ] **Step 5: Commit** `feat(recite): gentle amber retries and slips summary`.

### Task 9: Remove dictation from recitation; privacy text

**Files:**
- Delete: `mobile/src/features/recite/arabicMatch.ts`, its test
- Modify: `mobile/modules/jariya-ui/ios/JariyaUIModule.swift` (drop `recognisesOnDevice`,
  `import Speech`), `mobile/modules/jariya-ui/ios/JariyaUI.podspec` (drop `Speech`),
  `mobile/src/native/jariyaUI.ts`, `mobile/modules/jariya-ui/index.ts` comment
- Modify: `mobile/app.json` `expo-speech-recognition.microphonePermission`,
  `docs/PRIVACY.md`, `app/assets/legal/privacy_policy.md`, `mobile/src/features/account/content.ts`

- [ ] **Step 1:** `grep -rn "recognisesOnDevice\|arabicMatch\|needs-download\|RECITE_LOCALE" mobile/src mobile/modules`
  → only the files above; delete/clean them.
- [ ] **Step 2:** Permission text →
  `"Jariya uses the microphone only while you speak a voice command or recite aloud. Recitation is followed by a model inside the app. Nothing is recorded or sent."`
  Add to the three privacy copies, after "Quran content and recitation audio", a section
  `## Reciting aloud` saying: while you recite, the microphone sound is checked by a speech model
  inside the app, only in the phone's memory and only while listening; it is never recorded,
  stored or sent, and Jariya never receives your voice or what was heard. Keep the three copies
  identical.
- [ ] **Step 3:** `npm test`, typecheck, lint, `node shared/scripts/strings.mjs --check` → clean;
  grep from Step 1 → no hits.
- [ ] **Step 4: Commit** `chore(recite): drop phone dictation from recitation; privacy text`.

### Task 10: Build and on-device acceptance (iPad)

- [ ] **Step 1:** EAS development build from the branch; install on the iPad; Expo from `mobile/`
  with `npx expo start --port 8082 --dev-client --clear`.
- [ ] **Step 2:** With airplane mode on and no Arabic keyboard installed: recite Al-Fatihah and
  Al-Ikhlas in Memorize and in a hifz test. Expect: words appear in order; a deliberately wrong
  word goes amber and clears when said right; a skipped word goes amber; restarting two words back
  and pausing at a waqf never go amber.
- [ ] **Step 3:** Read the `__DEV__` latency p90 from the Metro log → ≤ 500 ms. If over: measure
  mel vs model time; first shorten the window to 2.5 s, then try 2 intra-op threads, then the
  CoreML execution provider; re-run.
- [ ] **Step 4:** Ten-minute recitation: no audio dropouts or UI jank; note battery drop.
- [ ] **Step 5:** When the user's child recording arrives: add it as a `fixtures.json` case,
  regenerate streams, and measure the share of correctly said words shown without amber.
  **≥ 95 %** passes; below that, stop and decide with the user (tune, other model, or adults-only
  first).
- [ ] **Step 6:** Open the PR, then a production build → TestFlight (follow the jariya-release
  skill). Update `~/.claude/skills/jariya/handoff.md`.
