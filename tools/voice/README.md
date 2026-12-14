# Lesson voice

Spoken clips for the Arabic in the Arabic Ladder lessons, in a real teacher's cloned voice
(SILMA TTS, run on Google Colab's free GPU). Teaching Arabic only, never Quran.

1. `node tools/voice/export-lines.mjs` writes `lines.json`. It contains every Arabic word, example,
   teaching phrase and drill sentence, each keyed by a hash of its exact text. Rerun it after
   editing lessons. A line only needs a new clip when its text changes.
2. Open `voice_colab.ipynb` in Colab (File → Upload notebook), set the runtime to T4 GPU and run all.
   The teacher records about 10 s of the given passage, or you upload his recording.
3. Listen to the sample pairs (مَنْ / مِنْ, كِتَابٌ / كِتَابٍ and so on): each pair must sound different and
   each vowel must be the one written. Then download `jariya-voice.zip`. It holds `<key>.m4a` clips and `manifest.json`.

Before shipping: get the teacher's written consent to clone his voice, and label the audio as
AI-generated in the app. SILMA's terms require both. Never use SILMA's built-in demo voice.

## Endings

SILMA by default puts a sukun on the last letter of every line and rewrites the vowel marks of any
line with fewer than three. Both are switched off in the notebook, because they made different
lines the same sound (مَنْ = مِنْ, بَيْتٌ = بَيْتُ). Now a word or phrase on its own is voiced with
its written ending, and a whole sentence (ending in . or ؟) stops on its last letter, as in normal
reading. `import-clips.mjs` refuses a zip in which two different lines have the very same audio.
