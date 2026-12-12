# Lesson voice

Spoken clips for the Arabic in the Madinah Route lessons, in a real teacher's cloned voice
(SILMA TTS, run on Google Colab's free GPU). Teaching Arabic only, never Quran.

1. `node tools/voice/export-lines.mjs` writes `lines.json`. It contains every Arabic word, example,
   teaching phrase and drill sentence, each keyed by a hash of its exact text. Rerun it after
   editing lessons. A line only needs a new clip when its text changes.
2. Open `voice_colab.ipynb` in Colab (File → Upload notebook), set the runtime to T4 GPU and run all.
   The teacher records about 10 s of the given passage, or you upload his recording.
3. Check the samples, then download `jariya-voice.zip`. It holds `<key>.m4a` clips and `manifest.json`.

Before shipping: get the teacher's written consent to clone his voice, and label the audio as
AI-generated in the app. SILMA's terms require both. Never use SILMA's built-in demo voice.
