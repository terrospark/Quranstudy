# Jariya MVP Release Documentation

This document outlines the build configurations, deployment pipelines, database migrations, Android compatibility guidelines, and app store submission requirements for Jariya.

---

## 1. EAS Build Profiles & Deployment

The application uses Expo Application Services (EAS) for cloud builds and over-the-air (OTA) updates.

### Configuration (`mobile/eas.json`)
```json
{
  "cli": {
    "version": ">= 12.0.0"
  },
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal",
      "ios": { "simulator": true }
    },
    "preview": {
      "distribution": "internal",
      "channel": "preview"
    },
    "production": {
      "channel": "production",
      "autoIncrement": true
    }
  }
}
```

### Build Commands
- **iOS App Store Build:**
  ```bash
  eas build --platform ios --profile production
  ```
- **Android Google Play (AAB) Build:**
  ```bash
  eas build --platform android --profile production
  ```
- **Publish OTA Update:**
  ```bash
  eas update --channel production --message "Release v1.0.0"
  ```

---

## 2. Supabase Database Migrations

Apply the 9 core migrations (dated 2026-11-18 through 2026-11-24) to the production database:

1. `20261118000001_word_progress_local_review_date.sql` — Local review date indexing for FSRS timezones.
2. `20261119000001_habit_engine.sql` — Weekly hizb-quarters and reading consistency tables.
3. `20261120000001_vocabulary_infrastructure.sql` — Vocabulary learning states and lemma mapping.
4. `20261121000001_learning_engine.sql` — Review queues and Leitner box scheduling.
5. `20261122000001_algorithm_versions.sql` — Versioning for adaptive spaced repetition parameters.
6. `20261123000001_daily_learning_plans.sql` — Daily portion derivation and study targets.
7. `20261123000002_plan_activity_owner.sql` — Row level security (RLS) enforcement on learning plans.
8. `20261123000003_study_time_preference.sql` — Preferred study notifications and reminder hours.
9. `20261124000001_offline_replay_events.sql` — Durable offline write queue and idempotent synchronization replay.

### Migration Deployment Command
```bash
supabase db push
```

---

## 3. Android Compatibility & Performance Architecture

Jariya is engineered to run with 60 fps smoothness across all Android devices, from entry-level 2 GB RAM phones to premium foldables and tablets.

### A. Screen Size & Density Budgets
- **320 dp (Compact / Foldable cover screens):** Text containers and steppers wrap cleanly. The Mushaf layout engine dynamically fits the 15-line grid to available width (`containerWidth = Math.max(0, width - 36)`) with proportional glyph scaling, ensuring zero line overflows.
- **360 dp (Standard Android):** Default viewport for standard devices (Samsung A-series, Pixel a-series).
- **Edge-to-Edge & Navigation:** Enabled via Expo SDK 58 edge-to-edge support with transparent status and navigation bars.
- **Predictive Back Gestures:** Enabled in `app.json` (`predictiveBackGestureEnabled: true`) with smooth Android 14+ predictive back transitions.

### B. Accessibility & Font Scale
- **Dynamic Type Scaling:** Latin UI text respects system accessibility font scaling up to `MAX_FONT_SCALE = 2.0` (200%).
- **Sacred Quran Stability:** Arabic Mushaf lines maintain fixed line box proportionality to preserve calligraphic integrity and avoid word collisions (`allowFontScaling={false}` on sacred glyphs, while transliterations, translations, and glosses scale).
- **High Contrast:** Automatically switches to high-contrast monochrome modes (`#000000` / `#FFFFFF`, 21:1 contrast) when Android's system high contrast mode is toggled.

### C. Low-RAM (2 GB) Device Optimizations
- **Windowed Paging:** `MushafPager` uses `windowSize={3}`, `maxToRenderPerBatch={1}`, and `initialNumToRender={1}`.
- **Clipped Subviews:** `removeClippedSubviews={Platform.OS === 'android'}` unmounts offscreen pages instantly from native view hierarchies.
- **Selective Word Re-rendering:** In `MushafPager`, audio word ticks re-render only the single line containing the active verse; all other 14 lines on the page skip re-rendering.
- **Zero Reanimated Overhead:** On Android, `WordSurface` is rendered as a lightweight plain `View` rather than `Animated.View`, eliminating JS-to-UI thread bridge overhead for ~1,000 words per page.

---

## 4. App Store Submission & Privacy

### App Store Screenshot Order (Madinah Night First ⭐)
1. **Screenshot 1:** **Madinah Night Mushaf Page** — The signature dark emerald & gold Mushaf page showing Surah Al-Mulk (Page 562) or Al-Fatihah (Page 1) with ornate cartouche.
2. **Screenshot 2:** **Today Screen** — Clean portion-first layout, Hijri date, weekly hizb-quarters progress (`۞ ۞ ۞ ◇`), and single prominent "[ Continue reading ]" button.
3. **Screenshot 3:** **Hifz & 604-Cell Khatm Grid** — Authentic 30 Juz column matrix with memorized and read progress.
4. **Screenshot 4:** **Unified Word & Tafsir Sheets** — Clean sacred typography on warm paper with verse study.
5. **Screenshot 5:** **Facing Two-Page Spread** — iPad landscape mode with authentic Right-to-Left Arabic book orientation.

### Privacy Labels (App Store & Google Play)
- **Data Used to Track You:** None (0).
- **Data Linked to You:** User ID, Contact Info (Email for account login only).
- **Data Not Linked to You:** Diagnostic performance metrics.
- **Third-Party Trackers & Ads:** Completely removed. No ad networks, no analytics trackers, no data brokers.
- **Offline Integrity:** 100% of Quran text, audio, and font files can be cached for zero-network reading.

---

## 5. Licensing & Attribution Audit

- **QCF V2 Font Calibrations:** King Fahd Glorious Quran Printing Complex (KFGQPC) page fonts used with standard attribution.
- **Uthmanic Hafs Font:** Distributed with proper licensing notice in `assets/fonts/`.
- **Reem Kufi:** SIL Open Font License (OFL-ReemKufi.txt).
- **Figtree:** SIL Open Font License (OFL-Figtree.txt).
- **Crimson Pro:** SIL Open Font License (OFL.txt).
- **Corpus Data:** Raw Quran Foundation database dumps excluded from git tracking (`.gitignore`).
