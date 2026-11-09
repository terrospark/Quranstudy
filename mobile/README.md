# Jariya on your iPhone

## One-time setup

1. Install **Expo Go** from the App Store on your iPhone.
2. Make sure the iPhone is on the **same Wi-Fi network** as this computer.
3. In a terminal, go to this folder: `cd mobile`
4. Copy the settings file: `cp .env.example .env`, then open `.env` and fill in
   `EXPO_PUBLIC_SUPABASE_ANON_KEY` (the local Supabase anon key).
5. Install the packages: `npm install`

## Every time you want to run the app

1. Start the API server (port 3001) and local Supabase (port 54321). Both must be running.
2. In this folder, run: `npm start`
3. A QR code appears in the terminal. Open the iPhone **Camera** app and scan it.
   Tap the banner to open the app in Expo Go.
4. Sign in with `tester@example.org` / `test-password-123`.

To judge speed, start with `npx expo start --no-dev --minify` instead of `npm start`.
Development mode adds checks that make scrolling and animations slower than they
really are.

## If the phone cannot connect

The Fedora firewall may be blocking the connection. Run:

```
sudo firewall-cmd --add-port=8082/tcp
```

Add `--permanent` to keep it after a reboot. Ports 3001 and 54321 need to be
open too if they are not already.

If this computer's Wi-Fi address changes (check with `ip -4 addr`), update the
address in `.env` (`EXPO_PUBLIC_API_BASE_URL`, `EXPO_PUBLIC_SUPABASE_URL`) and
in `server/.env` (`PUBLIC_BASE_URL`), then restart the API and `npm start`.

## What's new in stage 2

- **Memorize:** a Quran sky with a star for each surah, which grows brighter as you memorize it. You can set a target (a juz or a range of surahs, with an optional weekly pace) and tap a surah to mark its ayat as learning or memorized.
- **Review session:** reviews one ayah at a time. Recite it from memory, reveal the text, play the recitation if you want to check, then answer "I struggled" or "I remembered". A summary shows at the end.
- **Family:** a card for each profile. Tap a card to switch to that profile, or add a child (this needs parental consent by email).
- **Child page:** move a child along the learning path, and set their main goal, daily wird and memorization target. It also shows the last 14 days and their streaks. You can rename or remove a child here.
- **Mini player:** recitation keeps playing when you close the reader. A pill above the tab bar shows the surah and ayah, with play/pause and stop. Tap it to go back to the reader.
- **Account (in Settings):** download your data, withdraw parental consent, delete your account, and read Privacy and About & credits.
