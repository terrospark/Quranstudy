# Jariya in React Native (Expo), stage 1: base, Today and the reader — design spec

Status: approved in conversation, written for review · 2026-11-08

## 1. Why

The Flutter app runs on the user's iPhone only as a Safari web build, which feels laggy and not like a real
app. The user has no Mac, so a native Flutter build is out of reach for now. They chose to rebuild Jariya in
React Native with Expo so it runs natively in **Expo Go** on iPhone (and Android) straight from this machine.

## 2. Decisions

| Topic | Decision |
|---|---|
| Framework | React Native + Expo, TypeScript, latest Expo SDK supported by the App Store Expo Go |
| Flutter app | Replaced fully. `app/` keeps working until stage 4 ends, then is retired |
| Design | Screens are built straight to the Noor mockups (part 2 folds into the rewrite). Part 1's foundation spec (`2026-11-08-ux-foundation-design.md`) is the design authority: palettes, contrast rules, glass strengths, motion springs, haptics vocabulary, brand, Ripple components |
| Server | Unchanged. The app uses the existing `/v1` API and Supabase auth |
| Expo Go only | Every library must run inside Expo Go (no custom native code). Live Activity and widgets (part 4) will need a development build later |
| Location | New `mobile/` folder at the repo root |

### Stages

| Stage | Scope |
|---|---|
| **1 (this spec)** | Base (tokens, theme, glass, navigation, sign-in, API client, audio) + Sign in, Today, Read list, Reader, Settings (theme and appearance) |
| 2 | Memorize (Quran sky, reviews), Family and profiles, account and data screens |
| 3 | Words practice with Quranic Arabic Corpus data |
| 4 | Onboarding, child mode, lessons, reminders (local notifications); retire Flutter |

Behaviour and data rules from `docs/PLAN.md` stay in force. Quran text never animates, blurs or glows.

## 3. Libraries

| Need | Library |
|---|---|
| Routing, tabs, stacks | `expo-router` (file-based; full-screen routes outside the tab group) |
| Glass | `expo-blur` `BlurView` (tint follows the theme) |
| Animation | `react-native-reanimated` (springs from the foundation tokens), `react-native-gesture-handler` |
| Shapes | `react-native-svg` (Ripple, ج mark, rings) |
| Haptics | `expo-haptics` behind our `haptics` module (`select`, `tick`, `reveal`, `complete`, `refresh`, `warn`) |
| Fonts | `expo-font`: Sora, Inter, Amiri Quran, Noto Kufi Arabic (copied from `app/assets/fonts`) |
| Audio | `expo-audio` (chapter playback across ayahs, word taps); position updates drive the highlight |
| Server data | `@tanstack/react-query` (cache, retries, refetch on focus) |
| App state | `zustand` (theme settings, audio state, active learner), persisted with `@react-native-async-storage/async-storage` |
| Auth | `@supabase/supabase-js` with session storage in `expo-secure-store` |
| Tests | `jest-expo`, `@testing-library/react-native` |

No UI kit. Rejected: React Navigation directly (expo-router is built on it, file routes are simpler); Tamagui or
NativeWind (the foundation calls for our own design system).

## 4. Structure (`mobile/`)

```
app/                      expo-router routes
  _layout.tsx             fonts, theme, query client, auth gate, intro
  sign-in.tsx
  (tabs)/_layout.tsx      tucking glass tab bar
  (tabs)/today.tsx  (tabs)/read.tsx  (tabs)/memorize.tsx  (tabs)/family.tsx
  reader/[chapter].tsx    full screen, outside tabs
  settings.tsx            full screen
src/theme/                palettes.ts, theme.ts (useJariya), contrast.ts, motion.ts
src/ui/                   Glass, TabBar, LargeTitle, Sheet, RippleStreak, RippleLoader, JeemMark, Shimmer
src/api/                  client.ts (fetch + auth header + errors), content.ts, dailyPortion.ts, me.ts, types.ts
src/audio/                player.ts, wordTiming.ts
src/features/today/  src/features/reader/
src/haptics.ts  src/config.ts
```

Each folder has one job. Screens use features, features use `api/`, `audio/` and `ui/`, and nothing imports from a screen.

## 5. Base

- **Config:** `EXPO_PUBLIC_API_BASE_URL` (default `http://192.168.68.164:3001`), `EXPO_PUBLIC_SUPABASE_URL`
  (`http://192.168.68.164:54321`), `EXPO_PUBLIC_SUPABASE_ANON_KEY`, read from `mobile/.env` (git-ignored, with
  `.env.example` committed). Metro runs on port **8082**; 8081 is the web preview.
- **Theme:** palettes ported verbatim from the foundation spec §4.1 (four variants, sky tints per day band).
  `useJariya()` gives the active roles. Settings store **Theme** (Noor / Night & Gold) and **Appearance**
  (System / Light / Dark); the default is Noor + System. The status bar style follows the active brightness.
  A unit test checks every text role against `bg` and the glass surface (≥ 4.5:1), and `outline` against `bg` (≥ 3:1),
  in all four variants.
- **Glass:** `<Glass strength="bar|card|sheet">` = `BlurView` (intensity mapped from blur 20/22/30) plus the
  glass gradient, edge and top highlight from the palette. It falls back to the solid `surface` when **Reduce glass
  effects** is on, or when the system Reduce Transparency or Reduce Motion setting is on (both readable through
  `AccessibilityInfo`).
- **Navigation:** phones get a floating glass tab bar with Today, Read, Memorize and Family (Words is hidden until
  stage 3). Scrolling down tucks it into a pill showing the current tab, plus a round "continue" button that opens
  the last reader position. Scrolling up or tapping the pill expands it. Snappy spring. The reader and settings open
  full screen with native stack transitions (edge swipe back on iOS). Tablet sidebar layouts come in stage 4 with
  the other iPad extras; tablets use the phone layout until then.
- **Large titles:** a `LargeTitle` header (Sora, collapses to a centred title on a glass bar) for the tab roots.
- **Sheets:** stage 1 uses the native modal sheet (`presentation: 'formSheet'` with detents) for word details,
  ayah actions and reader settings.
- **Auth:** email and password sign-in with Supabase. The session is kept in secure storage. Every API request
  sends `Authorization: Bearer <access token>`. Signed out → the Sign in screen. A 401 → refresh once, then sign out.
  Create account and child accounts stay in Flutter until stage 4; the Sign in screen links to the web for now.
- **Active learner:** `/v1/me` gives the profiles. The active learner id is persisted, defaulting to the adult's own profile.
- **Errors:** network failure shows an inline retry card with the server's message where safe. Nothing crashes on
  an empty response. Loading uses `Shimmer` placeholders. There are no spinners anywhere.
- **Intro:** native splash on plain `bg` (light and dark variants), then the ج draws in (≈ 900 ms, from the logo
  SVG path), the Ripple dot pulses once, and the mark fades as Today appears. It plays once per launch and is
  skipped under Reduce Motion.

## 6. Screens

**Today**
- Sky gradient from the band tint.
- Header: small time-of-day label and the learner's name.
- Daily Portion card:
  - السَّلَامُ عَلَيْكُمْ at the top (Noto Kufi Arabic);
  - the portion title on one line, ellipsized, never broken mid-name;
  - the progress ring;
  - "Continue reading", which pushes the reader so back returns to Today.
- Ripple streak card: N rings, "N-day streak", grace-day line. At 0 days it shows "Start your streak today" instead
  of a lone dot.
- Memorize summary card (read-only in stage 1, from `/v1/learners/:id/hifz/summary`).
- Reflection of the day (`/v1/reflection`).
- Pull to refresh uses `RippleRefresh`.
- Finishing the daily portion plays the Ripple celebration once when Today is next visible, with `haptics.complete`.

**Read list**
- Large title "Read the Quran".
- Pinned Surah / Juz segmented switch.
- Surah rows: number ring, English name and meaning, ayah count, Arabic name.
- Tapping a row opens the reader.

**Reader** (feature parity with the Flutter follow-along, in the new look)
- Header: surah name in Arabic, a bookmark/progress chip, settings, close.
- Ayah-focus layout: word grid (Uthmani text with the gloss under each word), the translation below it, and the
  ayah number ring.
- Follow-along:
  - Chapter playback continues across ayahs.
  - Word segments come from `/v1/content/recitations/:reciter/chapters/:chapter`.
  - The current word gets the accent pill (accent 26%) and the current ayah the accent band (accent 9%), fading 600 ms
    unless Reduce Motion is on.
  - Auto-scroll keeps the playing ayah in view, pausing for 4 s after the user scrolls.
- Tap a word: it plays the word audio and opens the word sheet (gloss and transliteration).
- Tap the ayah number: actions sheet (play from here, mark done for daily portion ayahs, `haptics.tick`).
- Pill bar: play/pause, bookmark, settings, layout.
- Settings sheet: text size, translation on/off, reciter.

**Settings:** Theme, Appearance, Reduce glass effects, Sign out. Account and data screens come in stage 2.

## 7. Data and audio

- **API types:** written in `src/api/types.ts` to match the server's JSON (chapters, verses with words and translations,
  recitation timings, daily portion and streak, me/learners, reflection, hifz summary).
- **Endpoints used:** `/v1/me`, `/v1/content/chapters`, `/v1/content/juzs`, `/v1/content/chapters/:c/verses`,
  `/v1/content/recitations/:r/chapters/:c`, `/v1/content/reciters`, `/v1/learners/:id/daily-portion` (+ `/done`, `/log`),
  `/v1/learners/:id/hifz/summary`, `/v1/reflection`.
- **Word timing:** `wordAt(segments, positionMs)` is ported from Flutter's `word_timing.dart` and unit-tested with
  the same cases.
- **Player:** one `player` service holds the queue of ayah audio files for a chapter and advances on finish. It
  exposes `{ verseKey, wordPosition, playing }` to the UI and plays word audio on tap (pausing the chapter, then resuming).

## 8. Testing

- **Unit tests:**
  - contrast across four variants;
  - `wordAt`;
  - ayah queue advance;
  - API client auth/refresh/error handling;
  - streak ring counts;
  - portion title formatting.
- **Component tests:**
  - tab bar tucks and expands;
  - glass falls back to solid when Reduce glass is on;
  - reader highlights the playing word and ayah;
  - Today shows the greeting, streak, and the Continue button pushing the reader;
  - Sign in flows to Today;
  - error card with retry.
- **On device:** the user opens the app in Expo Go on their iPhone (same Wi-Fi), in both themes and both modes. Check
  that playback with follow-along works through a whole surah, and that scrolling and the tab bar feel smooth.

## 9. Out of scope (later stages)

- Memorize screens beyond the summary card, Family, account and data, Words, onboarding, account creation,
  child mode, lessons, reminders, iPad sidebar and wide layouts.
- Long-press previews, Live Activity and widgets.
- Web build of the React Native app; the Flutter web preview stays until stage 4.
