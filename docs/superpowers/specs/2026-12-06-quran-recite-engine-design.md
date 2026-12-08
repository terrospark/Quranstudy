# Recitation: Jariya's own Quran listener (design)

Replaces the phone's dictation (`expo-speech-recognition`) for Memorize recitation and the hifz
test's "recite" reveal. Chosen 2026-12-06 after the iPad kept saying "This phone can't follow
recitation on the device" through builds 5–6 and three OTA fixes.

## Why
The learner recites from memory and Jariya follows word by word. Today that depends on Apple's and
Google's dictation: whether it runs at all depends on each device's settings and languages (the
iPad never worked), it is trained on everyday speech rather than tarteel, it adds about a second of
delay, and it only gives words, so it cannot tell a wrong vowel or a skipped word well.

The user asked for "something very smooth and sharp with zero latency and perfect". Measurable
version:
- **Fast**: a word lights up within ~0.3–0.5 s of being said, on a 2021-or-newer iPhone/iPad.
- **Sharp**: correct recitation is almost never marked wrong; a wrong or skipped word is caught.
- **Same everywhere**: every supported iPhone, iPad and Android phone, offline, no settings.
- **Private**: audio never leaves the device and is never stored (unchanged promise).

## Approaches considered
- **A. Ship a Quran-specific speech model in the app (chosen).** A small model trained only on
  Quran recitation hears the sounds (harakat, madd, ghunnah) and Jariya compares them with the
  passage it already knows. Works the same everywhere, offline. Costs: engineering (native audio +
  model), ~23 MB more app size, unknown accuracy on children.
- B. Harden the phone's dictation. Cheap, but keeps the device lottery, the delay and the weak
  mistake detection. Rejected: cannot meet the bar.
- C. Big model on a server. Most accurate for tajweed, but sends audio off the phone (breaks the
  privacy promise), needs a GPU server Hostinger doesn't offer, adds network delay. Rejected.

## The model
[Hisnlabs/tajweed-v2](https://huggingface.co/Hisnlabs/tajweed-v2), Apache-2.0 (base
tarteel-ai/whisper-base-ar-quran Apache-2.0; teacher obadx/muaalem-model-v3_2 MIT; phonetizer
quran-transcript MIT). Use `onnx/model-int8.onnx` (22 MB, phoneme head only).
- Input `mel` float32 `[1, 80, frames]`: Whisper 80-bin log-mel of 16 kHz mono, real length, even
  frame count ≤ 3000; `riwaya` int64 `[1]` = 0 (Hafs).
- Output `logprobs` float32 `[1, frames, 43]`: 50 frames/s, index 0 = CTC blank, 1–42 = symbols in
  its `config.json`. Decode: argmax per frame, collapse repeats, drop blanks; keep each symbol's
  probability and frame time.
- Mel must match faster-whisper's `FeatureExtractor(feature_size=80)` exactly (n_fft 400, hop 160,
  Hann, Slaney mel filters, log10 clamped to max−8, then (x+4)/4).
- The reference `inference.py` pads 0.4 s of silence on each side before computing the mel.

### Spike results (2026-12-06, desktop CPU, int8; throwaway code in `.scratch/recite-spike/`)
- Correct recitation, Alafasy / Husary / Minshawy, Al-Fatihah + Al-Ikhlas + An-Nas: **191/192
  words ok** (one false "added" flag on ٱلْمَغْضُوبِ, Minshawy).
- Reciting 114:2 while 114:3 was expected: first word flagged for all three reciters.
- Audio cut so recitation starts mid-ayah: words not said were flagged in 2 of 3 cases
  (offline whole-clip scoring; the streaming tracker below must do better).
- White noise: 192/192 at 20 dB SNR, 188 at 10 dB, 184 at 5 dB.
- Speed: ~60 ms per audio-second; a fixed 3 s window costs ~180 ms (model alone ~130 ms on one
  thread). Re-running every 300 ms, the decoded sounds trail the audio by ~0.3 s.
- Not yet tested: children's voices (card: "Women's and children's voices come mostly from the
  learner data"; training is mostly adult men), a real phone's speed.

## Goals
1. Follow a recitation word by word with the gentle behaviour below, in Memorize (ReciteCard on the
   Memorize tab) and the hifz test / method session "recite" reveal.
2. One engine for iOS and Android, offline, no OS speech settings.
3. Keep the privacy promise word for word: audio only in memory, only while listening, never sent,
   stored or logged.

## Non-goals (first version)
- Tajweed feedback (madd counts, ghunnah, qalqalah). The model can do it later; v1 uses its sounds
  only to decide whether each word was said right.
- Warsh or other riwayat (Hafs only).
- Grading, scores, streaks on the Memorize recite card: reciting there changes no memorization
  status (as today). The hifz test keeps its existing grading (below).
- Replacing `expo-speech-recognition` for reader voice commands (`VoiceCommandSheet.tsx` keeps it).

## Anti-goals (failure even if it "works")
- A correct child's recitation being stopped or marked wrong often enough to discourage them.
- Visible stutter: the word highlight jumping back and forth as the model changes its mind.
- Any audio or transcript leaving the device.

## What the learner experiences (gentle)
Unchanged look of ReciteCard / the hifz test: words are hidden until said; the current word is
the next to say.
- Said right → the word appears (state `said`), the next becomes `current`.
- Said wrong (a different word, a clear wrong vowel/letter) → the current word turns **amber**
  (new state `retry`) and stays the current word. The tracker waits; when the learner says it
  again correctly it appears as `said` and is remembered as a slip. No sound, no popup.
- Skipped (they say the next word(s) instead) → the skipped word turns amber and the tracker keeps
  waiting on it; it does not jump ahead. (They can tap peek, as today, to reveal it as `helped`.)
  When they then say the missing word, the words they had already said right after it (up to 3)
  appear at once; they are not made to say them again. *(Builder-check call: gentler for children.)*
- Isti'adha (أعوذ بالله من الشيطان الرجيم) and basmalah said before the first word are quietly
  accepted and ignored, never amber; the generator also writes their reference sounds.
  *(Builder-check call.)*
- Pausing and starting again a few words back (ibtida) is normal recitation and never a mistake:
  words already said stay said.
- Stopping at a waqf (pausal form: tanween → alif/silence, ة → ه, last vowel dropped) is never a
  mistake.
- At the end, a summary line lists the slips (words that went amber), alongside the existing
  helped count. Exact copy: builder proposes, in en/ar/ha via `shared/strings`.
- **Hifz test grading**: a slip counts like a peek today, i.e. `hinted` → the ayah grades `hard`
  in `grade.ts` (`talliesFromRecite` → `gradeAyah`), so it comes back a little sooner. A word never
  said right (only peeked) stays as today. *(My call; user did not choose — confirm on review.)*
- Amber needs confidence: only after the mismatch is stable across at least two successive model
  runs, so a half-said word never flashes amber.

## How it is built (my calls; the user handed over the how)
1. **Native listener** — extend the local Expo module (`mobile/modules/jariya-ui`, today iOS-only,
   Swift) or add a sibling `jariya-recite` module with iOS (Swift) and Android (Kotlin) code:
   - Microphone at 16 kHz mono (AVAudioEngine tap with conversion / AudioRecord), ring buffer of
     the last few seconds, in memory only. Audio session set for record + playback-friendly
     category; released the moment listening stops or the app leaves the foreground.
   - Every ~250 ms: log-mel of the latest window (target 3 s, tune for speed), run the ONNX model
     (`onnxruntime-objc` / `onnxruntime-android`; try CoreML / NNAPI execution providers only if
     CPU misses the budget), greedy CTC decode.
   - Emits to JS: `{ windowStartMs, symbols: [{ s, p, tMs }] }`. JS never touches audio.
   - Model file bundled in the app (works offline from first launch, one versioned unit with the
     reference data).
2. **Reference sounds** — an offline script (Python, `quran-transcript` + the model's `imam.py`
   logic) writes, for every word of the Quran, its expected sounds in each form it can take:
   `mid` (inside continuous recitation), `stop` (pausal form when the reciter stops after it),
   `start` (when the reciter begins on it: hamzat al-wasl pronounced, previous word's idgham
   absent). Also the ayah's first word when joined to the previous ayah. Spike: Al-Fatihah 1:1
   `ٱللَّهِ` → mid `للَااهِ`, stop `للَااااه`, start `ءَللَااهِ`; ~1 KB gzipped per 44 words, so
   ~1–2 MB for the whole Quran, ~15 min to generate. Bundled with the app as a versioned asset,
   loaded per surah. The generator and its pinned versions live in the repo (e.g. `tools/recite/`).
   - Word identity: the API's words (Quran.Foundation `text_uthmani`, keyed `s:a:position`) equal
     `quran_transcript`'s Uthmani words one-to-one once the attached waqf mark (` ۚ`, ` ۙ`, …) is
     dropped: 65/65 sample ayat on pages 1, 2, 50, 187, 300, 312, 604 matched. The generator must
     verify all 6,236 ayat and fail loudly on any mismatch.
3. **Tracker** (TypeScript, pure, unit-tested; replaces `arabicMatch` for reciting) — keeps a
   cursor on the current word. On each model result it aligns the stable part of the heard sounds
   (symbols older than the window's last ~0.3 s, which the model will not revise) against the
   expected forms of the current word and the next few, and decides: said / retry / skip / restart
   further back / nothing yet. It also skips over sounds that match words already said (ibtida).
   Thresholds (edit distance, symbol probability) are named constants tuned against recorded
   fixtures.
4. **Hook** — `useReciteSession` keeps its `ReciteView` shape for ReciteCard, HifzTestSession and
   MethodSession, plus the new `retry` word state and a `slips` count. `support` becomes simpler:
   `ready` / `denied` (microphone) / `unavailable` (only if the model fails to load, e.g. too old
   a device). `needs-download` goes away. `reciteSupport()` / `useReciteReady()` answer from the
   engine, not from OS speech settings.
5. **Removed**: the iOS `onDeviceLocale` / `recognisesOnDevice` checks, the temporary
   `reciteDiagnostics`, and recitation's use of `expo-speech-recognition` (reader keeps it).
   The unpushed branch `fix/ios-arabic-locale` (dictation fixes + diagnostics) is superseded.

## Testing
- **Golden fixtures**: short WAVs (everyayah.com reciters, plus at least one child and one adult
  non-professional recorded by the user) with expected outcomes: all correct; a skipped word; a
  wrong word; a restart two words back; a waqf mid-ayah; 10 dB noise. Kept small; licences noted.
- Mel parity test: native mel vs faster-whisper output on the same audio, within tolerance.
- Tracker unit tests in Jest using recorded symbol streams (dumped from the desktop spike), so the
  logic is tested without a device.
- On-device check on the user's iPad and one Android phone: time from word end to highlight, and
  CPU/battery over a 10-minute recitation.

## Acceptance
- Golden fixtures: every correct word shown; every planted mistake goes amber; no amber on waqf or
  ibtida.
- Child recording: ≥ 95 % of correctly said words shown without amber (if not met, stop and decide
  with the user: tune, other model, or ship as adults-only first).
- Highlight delay ≤ 0.5 s at p90 on the user's iPad; no dropped audio or UI jank while listening.
- Works with no Arabic keyboard or dictation installed, airplane mode on.

## Rollout
Needs a new native build (EAS production → TestFlight; Android build). Not an OTA. Old builds keep
the dictation path until updated. Privacy policy (`docs/PRIVACY.md`) and the microphone permission
text get one line saying recitation is followed by a model inside the app.

## Order of work
**iOS ships first** (user decision 2026-12-06): acceptance is on the user's iPad; Jariya ships only
to iOS today (`eas.json` submits iOS only). Android (Kotlin listener, its mel parity test, an
Android test device) follows as its own step and does not block the iOS release. The engine's
JS/TS side (tracker, reference data, hook) is platform-neutral from the start. Reference generator and
tracker first (testable on desktop), then the native listener, then the hook swap, then fixtures on
device.

## Left to the builder
Window length and run interval; exact tracker thresholds; module layout (extend `jariya-ui` vs new
module); whether to use CoreML/NNAPI; asset format for reference data; slip summary copy.
