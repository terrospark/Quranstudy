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

## What's new in stage 2.5

- **The family flow (Today):** every person on the account is a stream that fills as they read toward their daily goal, and all the streams join into one family flow. Tap a name on a stream to switch to that person. Below it: your progress ring, where to continue, and the week as seven water drops.
- **Daily goal and streaks:** "wird" is now called your **daily goal**. Your streak counts the days you met it ("12 days flowing"). A rest day keeps your streak.
- **Your stream joined the family flow:** when you reach your daily goal, a short celebration shows how many ayat you read, your streak, and who in the family is still reading. It shows once a day per person.
- **Child page:** a header with three numbers at a glance, the learning path as stepping stones, and four cards (main goal, daily goal, memorization target, rest days). Changes save as you make them; there are no Save buttons.
- **Settings:** grouped rows with icons. Buttons you can't use yet are outlined with grey text instead of faded.
- **Recitation:** in the reader's playback options you can play just this ayah, from this ayah, or the whole surah; repeat each ayah (1, 2, 3 or 5 times) and the whole range (1, 2 or 3 times); and change the speed. A ring on the ayah number shows "2 of 3" while it repeats, and a thin line shows how far through the surah you are. Repeat and speed are remembered for each person.
- **Lock screen:** recitation keeps playing with the screen locked, and the lock screen shows the surah and ayah with play and pause. (Expo Go may not allow this; the real app build will.)
- **Continue follows the recitation:** if you close the reader while it recites, "Continue reading" picks up at the ayah you last heard.
- **Faster:** smoother scrolling, quicker reader opening, and a shorter intro.
