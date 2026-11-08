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

## If the phone cannot connect

The Fedora firewall may be blocking the connection. Run:

```
sudo firewall-cmd --add-port=8082/tcp
```

Add `--permanent` to keep it after a reboot. Ports 3001 and 54321 need to be
open too if they are not already.
