# Reader follow-along: design spec (Noor round 2, part 1)

Status: approved in conversation, written for review · 2026-11-08
Source: "Jariya — Noor UI" design canvas, frames Reader and Word by word.

## 1. Context

After Phase 1 and the first Noor round, testing found:

1. Recitation stopped after the first ayah, and every word tap replayed the first word. Fixed
   separately (`fix/audio-next-track`: the audio engine stops the player before loading a URL).
2. Words are not followed during recitation.
3. There is no vocabulary practice (it was deferred as B1).
4. The screens do not match the Noor mockups closely enough.

The foundation chose to fix all of it, in three parts. Each part gets its own spec, plan and
build:

| Part | Scope |
|---|---|
| 1. Reader follow-along (this spec) | Ayah and word highlighting during recitation; reader matched to the Reader mockup |
| 2. Words | Words tab, review deck (Again/Hard/Good/Easy), "Words due" on Today, "Add to my words", word parts, root family, frequency, coverage |
| 3. Design fidelity | Today, Memorize sky, Family, Kids and the rest compared with each mockup and every visible gap closed; in-reader search if the Quran Foundation search API allows it |

**Decision recorded for part 2:** word morphology (root, lemma, part of speech, word parts) comes
from the Quranic Arabic Corpus morphology file v0.4, kept unchanged on the server, under the GNU
GPL with its terms of use: credit and a link to http://corpus.quran.com wherever it is used, and
the copyright notice kept in the file. The foundation downloads the file itself (the site asks for
an email). Quran text, translations and audio still come only from Quran Foundation.

## 2. Goal and success criteria

While a surah plays, the learner sees which ayah is being recited and which word, in the layout
of the Reader mockup.

Success looks like:
- Pressing play on Al-Fātiḥah highlights each ayah in turn, and inside it each word in turn,
  in step with the recitation, at any playback speed.
- The reader at phone size reads as the Reader mockup: no per-ayah button row, words with
  meanings in a right-to-left grid, ringed ayah numbers, translation ending in "(n)".
- Every action that was in the per-ayah row is still reachable from the ayah number.
- When word timings are missing, playback and ayah highlighting still work.

## 3. Data: word timings

Quran Foundation returns per-word timings for a verse when asked for audio of a reciter:
`GET /verses/by_chapter/{chapter}?audio={reciterId}` gives each verse an `audio` object with `url`
(the same per-ayah file the app already plays) and `segments`, a list of
`[index, wordPosition, startMs, endMs]` (some responses use `[wordPosition, startMs, endMs]`).
The plain recitations endpoint the server uses today returns no segments.

### 3.1 Server

The existing route `GET /v1/content/recitations/:id/chapters/:chapter` keeps its address,
parameters (`page`, `per_page`) and response shape, with one added field:

```json
{
  "audio_files": [
    { "verse_key": "1:2", "url": "https://verses.quran.com/Alafasy/mp3/001002.mp3",
      "segments": [[1, 80, 960], [2, 970, 1800], [3, 1810, 2460], [4, 2470, 5140]] }
  ],
  "pagination": { "per_page": 50, "current_page": 1, "next_page": null, "total_pages": 1, "total_records": 7 }
}
```

- Upstream call: `verses/by_chapter/{chapter}` with `audio={id}`, `fields=verse_key`,
  `words=false`, and the requested page and per_page. Verses without an `audio.url` are skipped.
- `segments` is normalised to `[wordPosition, startMs, endMs]`, all integers, `wordPosition >= 1`,
  `0 <= startMs < endMs`, sorted by `startMs`. Entries that don't fit are dropped, never guessed.
  When none remain, `segments` is an empty list.
- URLs go through the existing `resolveAudioUrls` handling.
- Cached as today (at most 7 days). The reciter id stays validated by the existing schema.

### 3.2 App data

- `AyahAudio` gains `segments: List<WordSegment>` (`position`, `start`, `end` as `Duration`),
  parsed defensively (bad entries skipped, missing field means empty list).
- A pure function `wordAt(List<WordSegment> segments, Duration position) -> int?` returns the word
  position whose range contains `position`. Between two words it returns the earlier word; before
  the first word it returns null; after the last word it returns the last word.

## 4. Playback

- `AudioEngine` gains `Stream<Duration> get position` (just_audio `positionStream`).
- `AudioState` gains `currentWord` (`int?`). The controller listens to the position while playing
  and updates `currentWord` only when the computed word changes. It resets to null when the ayah
  changes, on stop, and when there are no segments.
- `currentVerseKey` keeps its meaning. Positions are media time, so playback speed does not affect
  matching.

## 5. Reader screen

Matches the Reader frame of the mockup.

### 5.1 Header

Star count chip (left), surah name in Arabic as "سُورَةُ <name>" in Amiri Quran (centre), Mushaf
toggle and close as 40 px outlined circle buttons (right), 1 px bottom line.

### 5.2 Ayah block

- Words in a right-to-left wrap grid; each word is Arabic (Amiri Quran 27 px) over its meaning
  (Inter 12.5 px), in a 12 px rounded box, 14 px gaps.
- Ringed ayah number after the last word: 30 px circle, Noto Kufi Arabic numerals.
- Translation below in Inter 14.5 px, followed by "(n)" in grey.
- 1 px divider between ayahs.
- No per-ayah button row.

### 5.3 Follow-along

- Playing ayah: background white at 4.5%, ring and numeral white; other rings `#6B6B6B`.
- Playing word: its box white at 12%, Arabic pure white, meaning `#F2F2F2`. The highlight fades in
  over about 600 ms when effects are on and switches instantly when they are off. Quran text
  itself never animates.
- When the playing ayah changes, the list scrolls it into view, unless the user has scrolled in
  the last 4 seconds.
- In Mushaf view, ayah highlighting stays as today; word highlighting is not shown there.

### 5.4 Ayah actions

- Tapping the ayah number (44 px hit area) opens a sheet titled "Ayah c:v" with: Play from here,
  Repeat this ayah, memorization status (New / Learning / Memorized, for learners), and Mark done
  (only for ayahs in today's daily portion; shows "Done" when done).
- Ayahs in today's daily portion show a small check beside the ring: grey outline when not done, sky when
  done. Tapping the check marks the ayah done (the same action as in the sheet).
- Semantics: the ring is a button labelled "Ayah n, actions".

### 5.5 Word tap

Tapping a word opens the existing word sheet ("Hear it"). Part 2 extends the sheet.

### 5.6 PillBar

Reading mode, play (raised, white, soft glow when effects are on), bookmark (memorization status
of the focused ayah, as today), reading settings. Long-press on play keeps opening the audio
options. Search is added in part 3 if feasible.

## 6. Errors and fallbacks

| Situation | Behaviour |
|---|---|
| Reciter has no segments | Ayah highlight only |
| Segments malformed | Bad entries dropped server-side and app-side |
| Audio list fails | Existing error message; nothing else changes |
| Position stream errors | `currentWord` stays null; playback continues |

## 7. Testing

- Server (Vitest): segment normalisation (both tuple shapes, bad entries dropped, sorting);
  the route maps a mocked upstream `verses/by_chapter` response to the response shape above,
  including pagination and URL resolution.
- App unit: `wordAt` boundaries (before first, inside, gap, after last, empty); `AyahAudio`
  parsing; controller with a fake engine emitting positions updates `currentWord` and resets it on
  ayah change and stop.
- App widget: ayah block renders without the action row; tapping the ring opens the sheet with
  the right actions; the playing word gets the highlight; daily portion check marks done.
- Browser check on the web preview: Al-Fātiḥah plays through and the highlighted word advances.

## 8. Out of scope

Word parts, root family, frequency and "Add to my words" (part 2); search and the other screens
(part 3); gapless whole-surah audio.
