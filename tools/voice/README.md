# Lesson voice

Spoken clips for the Arabic in the Arabic Ladder lessons, in a real teacher's cloned voice
(SILMA TTS, run on Google Colab's free GPU). Teaching Arabic only, never Quran.

1. `node tools/voice/export-lines.mjs` writes `lines.json`. It contains every Arabic word, example,
   teaching phrase and drill sentence, each keyed by a hash of its exact text. Rerun it after
   editing lessons. A line only needs a new clip when its text changes.
2. Open `voice_colab.ipynb` in Colab (File → Upload notebook), set the runtime to T4 GPU and run all.
   The teacher records about 10 s of the given passage, or you upload his recording. To keep the
   voice of an earlier run, upload the same recording.
3. Listen to the sample pairs (مَنْ / مِنْ, كِتَابٌ / كِتَابٍ and so on) and the single letters: each pair must
   sound different and each vowel must be the one written.
4. Step 5 of the notebook makes every clip: about an hour for the whole ladder (some 1,900 lines),
   with the tab kept open. If it stops, run that cell again and it carries on from the last clip made.
   Step 6 downloads `jariya-voice.zip`. It holds `<key>.m4a` clips and `manifest.json`.
5. `node tools/voice/import-clips.mjs path/to/jariya-voice.zip`, from the repo root, puts the clips in the app.
6. `node tools/voice/shrink.mjs` makes them small (32 kb/s), because every Learner downloads all of them.

Before shipping: get the teacher's written consent to clone his voice, and label the audio as
AI-generated in the app. SILMA's terms require both. Never use SILMA's built-in demo voice.

## Real readers, a man and a woman (ADR 0031)

1. `node tools/voice/export-lines.mjs` after any change to the lessons.
2. `node tools/voice/build-recorder.mjs OUT.html` makes the recording page: one file, no server.
   A phone only lets a page use the microphone over https; on a computer, opening the file works.
3. Each reader records, presses "Send my recordings" and sends the zip. Part of the lines is fine.
4. `node tools/voice/import-readers.mjs ZIP...` cleans the sound, evens out the loudness and puts the
   recordings in the app. It lists lines that must be read again.
5. `node tools/voice/shrink.mjs`, as for the AI clips.
6. `node --test tools/voice/readers.test.mjs`, then the Learn tests in `mobile/`.

Never commit a reader's zip: it holds their name and their permission. Keep it with the foundation.
The AI voice below fills the lines nobody has read yet; it never replaces a person's recording.

## Endings

SILMA by default puts a sukun on the last letter of every line and rewrites the vowel marks of any
line with fewer than three. Both are switched off in the notebook, because they made different
lines the same sound (مَنْ = مِنْ, بَيْتٌ = بَيْتُ). Now a word or phrase on its own is voiced with
its written ending, and a whole sentence (ending in . or ؟) stops on its last letter, as in normal
reading. `import-clips.mjs` refuses a zip in which two different lines have the very same audio.

## Letters with no vowel

Where a lesson only names a letter ("the ن falls away"), the letter carries no vowel mark, so there
is nothing to read as written. `export-lines.mjs` gives such a line a `say` field with the letter's
name (نُونٌ), and the notebook speaks that. The clip is still keyed by the text shown. The export stops
if it meets an unmarked line whose name it does not know: add it to `LETTER_NAMES` there.
