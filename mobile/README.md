# Jariya on your iPhone

## One-time setup

1. Install **Expo Go** from the App Store on your iPhone.
2. Make sure the iPhone is on the **same Wi-Fi network** as this computer.
3. In a terminal, go to this folder: `cd mobile`
4. Copy the settings file: `cp .env.example .env`, then open `.env` and fill in
   `EXPO_PUBLIC_SUPABASE_ANON_KEY` (the local Supabase anon key).
5. Install the packages: `npm install`

## Every time you want to run the app

1. Start the updated API server (port 3001) and local Supabase (port 54321). Both must be running.
   The expanded reciter list is served by the server routes, so an older server will only show
   the existing Quran Foundation reciters.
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
- **Child page:** move a child along the learning path, and set their main goal, daily portion and memorization target. It also shows the last 14 days and their streaks. You can rename or remove a child here.
- **Mini player:** recitation keeps playing when you close the reader. A pill above the tab bar shows the surah and ayah, with play/pause and stop. Tap it to go back to the reader.
- **Word explanations:** in the reader, open a word's sheet and tap "Explain this word" to get a short note on the root, the form and a couple of related words. The note is written by a language model on the server and is shown while it is written, so the first words arrive after about 10 s and the finished note after 20–25 s. A word that somebody already asked about comes back at once. It needs `LLM_BASE_URL` in `server/.env` (see [`../docs/self-hosting-llm.md`](../docs/self-hosting-llm.md)); without it the sheet says the feature is not set up. It is capped at 30 new notes per account per day and is hidden in child mode.
- **Account (in Settings):** download your data, withdraw parental consent, delete your account, and read Privacy and About & credits.

## What's new in stage 2.5

- **The family flow (Today):** every person on the account is a stream that fills as they read toward their daily goal, and all the streams join into one family flow. Tap a name on a stream to switch to that person. Below it: your progress ring, where to continue, and the week as seven water drops.
- **Daily goal and streaks:** "daily portion" is now called your **daily goal**. Your streak counts the days you met it ("12 days flowing"). A rest day keeps your streak.
- **Your stream joined the family flow:** when you reach your daily goal, a short celebration shows how many ayat you read, your streak, and who in the family is still reading. It shows once a day per person.
- **Child page:** a header with three numbers at a glance, the learning path as stepping stones, and four cards (main goal, daily goal, memorization target, rest days). Changes save as you make them; there are no Save buttons.
- **Settings:** grouped rows with icons. Buttons you can't use yet are outlined with grey text instead of faded.
- **Recitation:** in the reader's playback options you can play just this ayah, from this ayah, or the whole surah; repeat each ayah (1, 2, 3 or 5 times) and the whole range (1, 2 or 3 times); and change the speed. A ring on the ayah number shows "2 of 3" while it repeats, and a thin line shows how far through the surah you are. Repeat and speed are remembered for each person.
- **Lock screen:** recitation keeps playing with the screen locked, and the lock screen shows the surah and ayah with play and pause. (Expo Go may not allow this; the real app build will.)
- **Continue follows the recitation:** if you close the reader while it recites, "Continue reading" picks up at the ayah you last heard.
- **Faster:** smoother scrolling, quicker reader opening, and a shorter intro.

## Root words

Most Quran words come from a three-letter root. For example ح م د (praise) gives *al-ḥamdu*, *Muḥammad* and *maḥmūd*.

- **In the reader:** tap a word. Besides playing it, the word sheet now shows its **root**, what the root means, the word's form (noun, verb and so on), and how often the root appears. **See all** opens the root page.
- **Root page:** every place the root appears, grouped by form. Tap an ayah to open it in the reader. The word from the root is tinted.
- **Words and roots:** open an ayah's actions (the ring on its number) and choose **Words and roots** to see each word of the ayah with its root.
- **Root of the day (Today):** one root a day, picked from the surah you were last reading.

### One-time setup (the root data)

Roots come from the **Quranic Arabic Corpus** (corpus.quran.com, GNU GPL, © Kais Dukes), which is credited in About & credits. Until the data is loaded, the root parts of the app stay hidden.

1. Download the morphology file from https://corpus.quran.com/download. The page asks for your email and your agreement to the licence.
2. Save it **outside** the project folder (never commit it).
3. Load it. From `server/`, with the API's `.env` in place:

   ```
   npx tsx --env-file=.env scripts/import-roots.ts /path/to/the-file.txt
   ```

   It takes a minute or two (it also fetches the English meaning of each word from Quran Foundation) and prints `Imported … words, … roots`. It is safe to run again.
4. Restart nothing: the next time you tap a word, the root appears.

## Daily session

One button on **Today** walks you through the day:

1. **Start today's session** opens the reader at the next ayah of your daily goal. A slim bar at the top shows "Step 1 of 4 · Read" and how much you have read. When you reach your goal, **Next** appears.
2. **Review** the ayat that are due (left out when none are).
3. **Root of the day:** a word from what you just read, in its ayah, with its root and meaning. **See all** opens the root page.
4. **Reflect** on the day's ayah.
5. The finish is the "your stream joined the family flow" moment, or a short summary if that already showed today.

Every step has a quiet **Skip**, and you can leave at any time: Today then says **Continue session · step 2 of 4** and picks up where you stopped, until midnight. Each family member has their own session. When everything is done, the button says **Session done ✓** and takes you back to reading.

## New look: Sand (phase 1)

Jariya has a new default look called **Sand**: warm cream and brown, with gold and teal accents, in light and dark. You can still pick Noor or Night & Gold in **Settings → Theme**.

- **Tabs:** the bar at the bottom has four tabs: **Today**, **Read**, **Practice** (the Memorize screen for now) and **Settings**, plus a **Search** tab (search itself is coming).
- **Family** now opens from **Settings → Family**.
- **iPad and iPhone:** the layout adapts.
- New fonts for titles, the interface and tafsir-style reading text are installed but not used on every screen yet. Later phases move each screen to them: Settings, the Qur'an home, the reader, Practice and vocabulary, and the session summary.

## The native layer (phase 1b)

The tab bar is now the system's, through `expo-router/native-tabs`. On iOS 26 that is the Liquid Glass bar with the separate round Search button, and it tucks away as you scroll; older iOS and Android show their standard bars. While a surah plays, the mini player rides inside the bar (full above it, compact when the bar tucks); without Liquid Glass it floats above the bar as before.

Controls are hybrid: the system draws them where it has one, Jariya keeps its own surfaces and type.

- `src/ui/native/SegmentedControl.tsx`: a SwiftUI segmented picker on iOS (`@expo/ui`), the `SegmentedPill` or `Segmented` grid elsewhere.
- `src/ui/native/Symbol.tsx`: SF Symbols on iOS (`expo-symbols`), the SVG `Icon` elsewhere, keyed by the same icon names.
- `src/ui/Glass.tsx`: chrome glass is `expo-glass-effect` on iOS 26 and the blur elsewhere; both are off under Reduce Transparency, Reduce Motion or **Settings → Reduce glass**.
- Tests: `jest.setup.ts` mocks the native packages with plain views that keep roles, labels and selection, so route tests find the controls as before.

Most screens can still run in Expo Go, including reciter selection and audio playback. **Reader
voice commands require a native development build** because speech recognition uses the phone's
native speech service; in Expo Go that action explains the limitation without blocking the reader.
After installing dependencies, create a development build with `npx expo run:ios` or
`npx expo run:android`, then use `npx expo start --dev-client`. Expo Go cannot provide speech
recognition.

Voice audio is not saved by Jariya. Recognition may use the device's configured speech service.
Quran search uses the selected Quran Foundation translation through the app server; the server's
Quran Foundation credentials must have the separate `search` permission enabled.

### iPad (phase 1c)

iPadOS puts the system tab bar at the **top** of the window, and Expo Go gives no way to move it. So on iPad the bottom bar is Jariya's own: a floating glass pill drawn like the iPhone's iOS 26 bar (same height, spanning the width, the selected tab on a tinted capsule) with a round Search button beside it, 12 pt above the bottom edge. It does not shrink on scroll. iPhone keeps the system bar. Both are built from one table (`src/ui/tabs/tabItems.ts`), so they always show the same tabs.

### Smoother (phase 1c)

Four things made the tab screens stutter on real devices; all four are gone:

- **Read** no longer sends every scroll frame to JavaScript just to remember the offset for the Surah ↔ Juz switch; the offset stays on the UI thread (`scrollY` on `LargeTitle`).
- **Today's river** no longer runs a flowing-dash animation, and **Memorize's sky** no longer twinkles. Both redrew a full-width drawing sixty times a second while the tab was visible. The Sand design has no looping animation; the one-time "your stream joined" fade stays.
- The accessibility flags (Reduce Motion, Reduce Transparency) are read into **one store** instead of being asked for by every component that cares, so screens no longer re-render once right after they appear.
- The **114-row surah list** and the **114-star sky** mount when you first open their tab, not at launch, so the app starts on Today sooner.

## Settings (phase 2)

Settings now looks like the rest of Sand: a **Share Jariya** banner at the top (it opens the system share sheet with one sentence; there is no store link yet), then four cards of rows with gold icons:

- **Reading:** Reader (font size, translation, playback), Daily reading goal, Theme, Mode (System / Light / Dark) and Reduce glass. Reading counter, Qur'an completion, Notifications, Downloads and Language are listed where they will live but say **Coming soon** and cannot be tapped.
- **Community:** Feedback and Contact us (coming soon).
- **About Jariya:** Share app, What's new (the release notes), Privacy policy and Acknowledgements; Rate app and Terms of service are coming soon.
- **Profile:** opens a screen with your account tools (download my data, withdraw parental consent, delete my account) and **Sign out**, which moved there from the bottom of Settings. **Family** is the row under it.

"Coming soon" never hides a fake: those rows get a real destination only when the feature exists.

## SwiftUI screens (spec §4.6)

On iOS the tab screens are SwiftUI, drawn by `@expo/ui/swift-ui` inside Expo Go: one `Host` per screen (`src/ui/swift/SwiftScreen.tsx`) with the native large title, toolbar and pull to refresh, Sand cards and pill buttons as system views (`SwiftCard`, `SwiftButton`), rings as `Gauge`s, and the system's loading and error views. What SwiftUI cannot draw (the river, the sky, the week drops, the star sky, Quran text in Amiri) stays React Native, hosted with `RNHostView`. Android, web and jest keep the React Native screens: each route file's default export is `swiftUIScreens() ? <XSwift/> : <XNative/>`.

- **Today** (`src/screens/today/`) — shipped first and checked on the devices; the session button, the root card and the memorize card share their logic with the React Native screen through `useSessionAction`, `useRootOfTheDayCard` and `useMemorizeSummary`.
- **Read home** (`src/screens/read/`) — the stats strip, Continue cards, the Surah/Juz pill and surah rows with rings, on the reading stats the server now computes. **Settings** (`src/screens/settings/`) and **Memorize** (`src/screens/practice/`) follow the same shape; their React Native versions remain for Android and web.

## Reader (phase 4, spec §6.2)

- **Top:** a slim header with Back, a chip naming the surah that is playing (or the one open; tap it for the playback sheet), the surah and juz **map**, a **more** menu (Playback, Reader settings, Show or hide translation) and Close. Under it a floating **audio pill**: play or pause, how far through the surah with a marker, the ayah's clock ("0:12 / 0:31") and your points.
- **Surah header:** a gold rule-and-seal frame (Jariya's own ornament) with the Arabic name and an info button (names, verse count, where it was revealed), then the basmala.
- **Word cells** have fixed heights worked out from the text size, so rows cannot overlap however the device measures Arabic text.
- **Bottom toolbar:** show or hide translation, Search, **Playback options** (centre), Bookmark, Reader settings.
- **Playback sheet** (`/reader/playback`): where you are ("Currently on: Surah … verse N | Page P"), the reciter (tap to change), what to play (**This ayah**, **From this ayah**, **This page**, **Whole surah**, **Custom range** with From and To ayah steppers), playback speed (a slider, 0.5× to 2×, with chips), the repeat rows, and a full-width Play or Pause.
- **Reader settings** now holds only text size and the translation switch.
- **Not built:** ranges that run past the end of the open surah ("to the end of the Qur'an"). The player plays one surah's audio list at a time; a cross-surah queue is a later piece.

## Practice (phase 5, spec §6.5)

- **The Practice tab** (`app/(tabs)/memorize.tsx`, SwiftUI on iOS, React Native elsewhere) now opens with vocabulary practice: a gauge showing how much of the vocabulary is mastered, "N mastered · N learning · N remaining", **Custom practice** and **Quick practice**, a **Words** card with the total count, then **Audio questions**, **Review and strengthen** (shows how many are due) and **Words by surah**. The existing memorized gauge, counts, target, star sky and review button stay underneath, under a plain **Memorize** label — the spec's separate Memorize card and full-screen star sky were not built; see the Phase 5 ledger for the ruling.
- **Vocabulary** is every distinct lemma in `quran_words` with a part of speech of noun, verb, adjective or proper noun and a gloss (4,738 words in the imported corpus). Progress is per learner, in the new `word_progress` table: `learning` until three correct answers in a row, then `mastered`; a wrong answer resets the streak and asks again tomorrow; the gap after a correct answer grows 1, 3, 7, 14, then 30 days.
- **Quiz modes:** `meaning` (Arabic word → pick the English), `word` (English → pick the Arabic), `audio` (hear the word, pick its meaning; falls back to `meaning` when the word has no recording), and `review` (today's due words first). Each question has four options, the wrong ones from the same part of speech with distinct meanings.
- **Screens:** `/practice/surah` (choose a recent reading or a custom surah and range), `/practice/length` (10 or 20 words), `/practice/quiz` (the quiz itself, full screen), `/practice/words` (search and filter every word).
- **Not built:** ranges that cross more than one surah in a single quiz (the quiz plays from one chosen range or picks from the whole vocabulary); a dedicated full-screen star-sky route.

## Reader in SwiftUI (spec `2026-11-12-reader-swiftui-design.md`)

- On iOS the Reader's **header buttons, audio pill and bottom toolbar** are SwiftUI, each a small native host placed over the list by React Native (`src/features/reader/swift/`). The Quran text, its list and the surah header stay React Native.
- The **playback, reciter, surah info and map sheets** are fully SwiftUI on iOS, built on `SwiftSheet` and `SwiftChips` (`src/ui/swift/`). The reader settings sheet (text size, translation) stays React Native.
- The **audio player sits directly above the bottom toolbar**. They **fold into two round buttons at the right edge** while the recitation plays and while you scroll the text down, and return on pause, on scrolling up, at the top of the surah, or on a tap of the chevron. The text stays unobstructed.
- **Following the recitation:** a new ayah starts on a reading line 15% down the space between the header and the bottom controls, whatever its height. Inside a long ayah the text holds still while the recited word is in the upper 60% of that space, then moves once to bring it back to the reading line, so it is read page by page with the word never under the controls. Your own scrolling pauses following for 4 seconds.
- The native bars are given exact widths in points (a percentage width left the audio pill half-width on a device).
- Android, web and the fallback path render the Phase 4 React Native components unchanged; the switch is `swiftUIScreens()`. Both paths read the same hooks (`usePlayAction`, `usePlaybackSheet`, `readerChrome.ts`).
- Differences from the React Native chrome: the native pill's progress bar has no marker dot; lists in sheets are lazy native rows, not SwiftUI `List`.

## Practice in SwiftUI (spec `2026-11-13-practice-swiftui-design.md`)

- On iOS every screen under Practice is SwiftUI: the **quiz** (all four modes), **Words by surah**, the **practice-length sheet** and **All words**. Android, web and jest keep the React Native screens; the switch is `swiftUIScreens()`.
- The pushed screens share `SwiftPage` (`src/ui/swift/`): one host with a hand-built top row (back or close, title), a scrolling body in a 608 pt column on iPad, and an optional pinned footer. The React Native wrapper insets it by the status bar and home indicator.
- Both renderers read the same hooks (`useQuizSession`, `useWordsBySurah`, `useAllWords`), so behaviour is shared. A double tap on a quiz option now sends one answer.
- Differences from the React Native screens: the search field is uncontrolled (it cannot be cleared from code); All words pages in when its last row appears.

## Script style (Reader settings)

- **Reader settings → Script** switches every Arabic word in the reader, the word sheet and the ayah-words sheet between **Uthmani** (the default, Amiri Quran), **Naskh** (Uthmani text in Scheherazade New), **Modern spelling** (Imlaei text in Scheherazade New), and **IndoPak** (the South Asian style, Noto Nastaliq Urdu). The choice is saved on the device.
- The server asks Quran Foundation for the IndoPak spelling of every word (`text_indopak`) along with the Uthmani one, so switching needs no extra request. A word without an IndoPak spelling shows its Uthmani one.
- Nastaliq glyphs are taller, so each script has its own font size and line height; the reader's fixed word-cell heights follow (`src/features/reader/script.ts`). The font is one entry there, so it can be swapped for a plainer face.
- Only the reader's Arabic changes. The review card, root pages and Today's reflection keep the Uthmani text.
- Not built: page-layout mushafs (fixed printed pages). Quran Foundation's mushaf list also needs access we do not have yet (see `docs/quran-foundation-access-request.md`).
