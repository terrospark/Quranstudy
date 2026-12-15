# 0021. Spoken Arabic in Route chapters

Date: 2026-12-12. Status: accepted.

## Context

Learners of the Madinah Route read Arabic they have never heard. Computer voices for Arabic either
drop the case endings the lessons teach, or are licensed in ways an app cannot use. A free,
commercially usable model (SILMA TTS, Apache-2.0 weights) can clone a voice from a short
recording, so the owner recorded the reference passage in their own voice and consents to its use.

## Decision

- Every Arabic line a chapter can show (explanation phrases, word tiles, examples, practice
  sentences and Arabic options) is a clip in `mobile/assets/voice`, made offline in Colab
  (`tools/voice/voice_colab.ipynb`) and brought in with `tools/voice/import-clips.mjs`, which
  fails if any line lacks a clip.
- `voiceClips.ts` maps the exact NFC text to its clip. A line whose text changes goes quiet until
  its clip is remade; it never speaks old words.
- Speakers on word tiles, examples and practice sentences (a gap sentence only once answered, so
  the voice never gives the answer away); voiced Arabic in an explanation is underlined with dots
  and reads itself when tapped.
- A "Which one did you hear?" page after the words: up to three rounds from the chapter's own
  voiced words, fixed order, unscored.
- The chapter tag says the Arabic is read by an AI voice. Offline, tap only, no autoplay except
  the listening round's word.
- Never Quran text: Quran audio still comes only from the recitation engine and QF.

## Consequences

About 3.4 MB of audio in the app. Changing lesson Arabic means rerunning export-lines, the
notebook and import-clips. An Arabic teacher should listen for wrong endings before release.
