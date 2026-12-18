# 0024. Adhkar audio from our own storage

Date: 2026-12-18
Status: accepted

## Context
ADR 0023 bundled the text of Ḥiṣn al-Muslim and left audio out: hisnmuslim.com has one MP3 per
dhikr (all 267 of the book's adhkar, about 98 MB at 64 kbps), far too much to bundle, and Expo
already refuses OTA updates over 1,000 assets.

## Decision
- The 267 files are copied unchanged (`<id>.mp3`, the hisnmuslim.com item id) into the public
  Supabase Storage bucket `adhkar-audio`. The API names where: `GET /v1/adhkar/audio` →
  `{ base_url, ids }`. `base_url` is `ADHKAR_AUDIO_BASE_URL` when set (https only), else that bucket
  of `SUPABASE_URL`; with neither it is null, `ids` is empty, and the app shows no play buttons.
  The list of recorded ids lives in `server/src/adhkar/audioIds.ts`.
- The app keeps that answer in the adhkar store (on the phone), asks again at most once an hour,
  and keeps the old answer when offline.
- A dhikr is streamed the first time and saved to the phone's cache as it plays, so it plays
  offline after that. No download screen.
- One voice at a time: a dhikr pauses the Quran player. "Play all" reads the chapter from the page
  shown and the page follows the voice.

## Consequences
- Moving the files means changing one server setting, not shipping the app.
- hisnmuslim.com going away does not silence the app.
- No new native modules (expo-audio and expo-file-system were already in), so no new build is
  needed for the native side.
