# Offline reciter downloads (short design)

Approved by the owner 2026-12-15 ("go ahead" on the design in chat).

## Intent

A learner saves a reciter's recitation on the phone, so a surah plays with no signal and
repeat listening costs no mobile data. Memorizers usually want a few surahs; some want a
reciter's whole Quran.

## Goals

- Download one surah for one reciter, or all 114 for a reciter.
- A downloaded surah always plays from the phone, with word highlighting, and with no
  connection at all (the ayah list is saved with the files).
- Works for every reciter source: Quran.com ayah files, Quran.com whole-surah files,
  mp3quran, AlQuranCloud.
- Shows what is on the phone per reciter (surahs, MB) and lets the learner remove it.
- Wi-Fi only unless the learner allows mobile data.
- A download that stops part way picks up where it left off.

## Non-goals

- Word-tap pronunciation clips and translation audio stay online.
- No downloads while the app is closed (iOS background transfer is a later step).
- No server changes.

## Anti-goals

- A download silently filling the phone or using mobile data the learner didn't allow.
- A half-downloaded surah being treated as offline-ready.
- Losing downloads when iOS clears caches (they live in the documents folder, not the cache).

## Approaches

1. **Chosen surahs only:** small, fits memorizing; can't take the whole Quran offline.
2. **Whole Quran per reciter only:** one tap but ~1 GB, no way to keep just a few surahs.
3. **Both (picked):** a download button per surah plus "Download all" per reciter. Covers
   memorizers and full listeners; costs a little more UI.

## How it works

- **Store** (`mobile/src/audio/downloads/`): files under `Paths.document/jariya-reciter-audio/
  <source>-<reciterId>/`, named by a hash of the file URL. A manifest per reciter (JSON file in
  the same folder) holds each completed surah: its ayah list (the `AyahAudio[]`, with segments),
  file names and bytes. A surah enters the manifest only once every file is complete.
  A small zustand store mirrors the manifests and the live queue for the UI.
- **Queue:** one download at a time per file set, 3 files in parallel; files already on disk are
  skipped, which is how a stopped download resumes (a whole-surah file that stopped restarts that
  file). The queue resumes when the app comes back to the foreground. Cancel and remove are
  supported.
- **Wi-Fi rule:** `expo-network` (new dependency, in Expo Go; needs a new native build for
  TestFlight) tells Wi-Fi from cellular. On cellular the queue waits, unless the learner turned
  on "Download over mobile data".
- **Playback:** `recitationQuery`'s fetch returns the saved list for a downloaded surah (no
  network). `player.startAyah` plays the local file when the URL is downloaded, before the
  existing AlQuranCloud cache lookup. Quran.com ayah reciters' basmala is the first file of
  Al-Fatihah, so downloading any surah for them also downloads Al-Fatihah.
- **UI:** the Listen / play options sheet gets a row for the current surah and reciter:
  "Download this surah" → "Downloading, 40%" → "On your phone · 24 MB" (tap to remove).
  The reciter picker shows, for the chosen reciter, "On your phone: 12 surahs, 340 MB" with
  "Download all" and "Remove", and a progress line while downloading. The reciter picker's
  download panel holds the "Download over mobile data" switch (my call: Settings is drawn twice, RN
  and SwiftUI, and the switch belongs next to the downloads it governs). Strings go through `shared/strings/en.json`.

## The 7-day rule (owner: "just go ahead" on the recommended option)

Quran content is cached at most 7 days (CLAUDE.md; ADR 0004/0007). Audio files stay on the
phone, but each downloaded surah records when its ayah list was last fetched (`syncedAt`).
Whenever the phone is online (app start, foreground), lists older than 3 days are fetched again
(a few KB each), so the window keeps rolling. A surah whose list is older than 7 days is not
played from the phone: the player streams as normal, and offline the download row shows
"Connect to refresh your downloads". This follows the pattern ADR 0007 accepted for text.

## Builder's calls (mine, open to change)

- Sizes are shown for what is already on the phone, not before a download starts: knowing a
  surah's size first would mean asking the audio host about every ayah file.
- Removing all downloads for a reciter also clears its manifest; removing a single surah keeps
  Al-Fatihah if other surahs still need its basmala.
- "Download all" goes surah by surah from Al-Fatihah, so each finished surah is usable at once.
