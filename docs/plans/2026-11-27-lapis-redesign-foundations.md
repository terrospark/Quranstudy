# Lapis Redesign, Stage 1: Foundations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the Expo client the redesign's shell: the Lapis theme as default, four tabs (Today, Read, Learn, Memorize) on a floating glass bar, and the non-MVP features hidden, without changing what any screen does inside.

**Architecture:** The app already routes colour through `palette()` / `useJariya()`, tabs through `TAB_ITEMS`, and floating bars through `Glass kind="chrome"`. This plan changes those three seams and adds one route (`learn`). Screen interiors are redrawn in later stages, one plan each.

**Tech Stack:** Expo SDK 58, React Native 0.88, expo-router 58 (`NativeTabs` and JS `Tabs`), `@expo/ui/swift-ui` on iOS tab screens, zustand, Jest 30 + React Native Testing Library 14.

**Spec:** the approved clickable prototype, version six: https://claude.ai/artifact/3BrboNaD6fRTwQDCSK62LP (boards: Today, Read/Surahs, Learn, Memorize, Colours, and their dark copies).

**Scope:** `mobile/` and `shared/strings/` only. `app/` (Flutter) and `server/` are untouched.

## Stages (one plan each; this file is Stage 1)

Each later plan is written when the stage before it has merged, because it names files as they then exist.

| Stage | Delivers | Prototype boards |
|---|---|---|
| 1 Foundations (this plan) | Lapis theme, four glass tabs, Learn tab, hidden features | Colours, tab bar on every board |
| 2 Daily loop | Today (new and returning), Daily Portion sheet, Done | Today, Today2, Portion, Done |
| 3 Reader | Study / Mushaf / Free roam switch, root threads, Listen, Tafsir, Ayah actions, Reciters, loading and offline states | Reader, Root, Listen, Tafsir, Ayah, Reciters, States, Surahs |
| 4 Learn | Friendlier stages, lesson, word practice, grammar | Learn, Lesson, Words, Grammar |
| 5 Memorize | Memorize plan, review, recite aloud (on-device speech recognition) | Memorize, MemPlan, Review |
| 6 Personal | Onboarding and Settings customisation, Prayer settings, Qibla, sign-in placement | Setup, Settings, PrayerSettings, Qibla, SignIn |

Stage 5 starts with a spike, before any UI: confirm `expo-speech-recognition` can recognise Arabic (`ar-SA`) with `requiresOnDeviceRecognition: true` on a mid-range Android phone. CONTRIBUTING.md rule 5 forbids sending data off the device, so if on-device Arabic is not available the feature does not ship in that form and the decision goes back to the foundation.

## Existing features with no prototype board

Cross-checked on 2026-11-27 against every route in `mobile/app/` and folder in `mobile/src/features/`. These stay in the MVP and keep working through Stage 1 (new colours, old layout). Each is assigned to the stage that must redraw it or consciously leave it; that stage's plan must name it.

| Feature (where it lives) | Stage |
|---|---|
| "Go further" reflect step and session summary (`app/session/reflect.tsx`, `summary.tsx`) | 2 |
| Reading totals, reading counter and Qur'an completion ring (`features/read/ReadingTotals.tsx`, `features/progress/KhatmahRing.tsx`). Their only home today is the Journey tab, which Stage 1 hides. **Needs a new home: user decision.** | 2 |
| Reader settings sheet: script (Uthmani, Naskh, Imlaei, IndoPak), translation picker (English and Hausa), text and translation size, word meanings, transliteration, word highlight box or glow, page style, keep screen on (`features/reader/ReaderSettingsSheet.tsx`) | 3 |
| Tajweed colours and legend (`app/reader/tajweed.tsx`) | 3 |
| Choose Mushaf and Offline Mushaf download (`app/mushaf-style.tsx`, `app/offline-mushaf.tsx`) | 3 |
| Reader map: jump to a surah, juz or printed page (`features/reader/MapSheet.tsx`, `PageJump.tsx`) | 3 |
| Surah info sheet (`features/reader/SurahInfoSheet.tsx`) | 3 |
| Recall mode in the reader toolbar (`recallMode` in `readerSettings.ts`) | 3 |
| Voice commands (`features/reader/VoiceCommandSheet.tsx`) | 3 |
| Now Playing pill above the tab bar (`ui/NowPlaying.tsx`); Stage 1 Task 5 only keeps it clear of the bar | 3 |
| Word Path, All words, Words by surah, word detail, quiz length (`app/practice/word-path.tsx`, `words.tsx`, `surah.tsx`, `word.tsx`, `length.tsx`) | 4 |
| Hifz workspace and per-surah ayah grid (`app/hifz.tsx`, `app/memorize/surah/[id].tsx`) | 5 |
| Interface language picker: English, Hausa (Beta), Arabic (Beta); first screen of a fresh install (`app/language.tsx`) | 6 |
| Welcome questions: who it is for, Arabic reading level by three samples, first step (`app/welcome.tsx`). The prototype's Setup board must be reconciled with these, not replace them. | 6 |
| Account pages: profile, about, privacy, what's new (`app/account/*`) | 6 |
| Settings rows: donate, share the app, community, acknowledgements, reset tips, show stats, haptics, reduce glass | 6 |
| Guest invitations to sign up, shown once each (`features/guest/guestNudges.ts`) | 6 |
| Prayer colours (`features/settings/PrayerColoursSettings.tsx`) | 6 |

Open questions raised by hiding features (Stage 1 Task 3 must not merge before the family one is answered):

- **Family:** installs that already have child profiles lose the way to manage them, and a child's phone loses `child-join`. Either keep family reachable for accounts that already have a child profile, or accept the loss for the MVP.
- **Search:** with the Search tab hidden there is no way to find an ayah by its words; "Find a surah" filters surah names only.

## Decisions this plan implements

| Decision | Source |
|---|---|
| Lapis and lamp gold is the default palette; Paper, Night & Gold and Noor stay as options | user, 2026-11-27 (prototype approval) |
| Tabs are Today, Read, Learn, Memorize, on a glass bar | user, 2026-11-27 |
| Journey, Search, family, Quran lock, algorithm lab and Playground are hidden in the MVP, not deleted | user, 2026-11-27 |
| UI text stays in the system font. The prototype's Bricolage Grotesque and Instrument Sans are not added | `docs/plans/2026-11-27-ui-foundations.md` (system font covers Hausa hooked letters; the prototype fonts were never checked for that). **Needs user confirmation.** |
| On Android the glass bar is a translucent surface with edge and shadow, not a live blur | `mobile/src/ui/Glass.tsx` comment: live `BlurView` is very expensive on Android. Target user is on a mid-range Android phone. **Needs user confirmation.** |
| In dark mode the main button is the light accent `#9DAEFF` with dark text, not the prototype's `#3F56C8` fill | existing rule tested in `contrast.test.ts`: `buttonFill` equals `accent` in every theme, and `#3F56C8` fails 4.5:1 as text on the dark background |
| Existing installs whose saved theme is Paper move to Lapis once; Noor and Night & Gold choices are kept | this plan (a saved Paper cannot be told apart from the old default) |
| Sign-in stays where it is: a guest reaches Today and the reader without an account | already true in `mobile/app/index.tsx` and `mobile/app/welcome.tsx`; no task |

## Global Constraints

- Quran text, translations and roots are displayed exactly as the server returns them. No task here touches Quran content.
- No new dependencies. Everything needed (`expo-blur`, `expo-glass-effect`, `expo-router`) is installed.
- No third-party SDK that sends data off the device.
- iOS tab screens are SwiftUI (`swiftUIScreens()` is true on iOS); Android uses the React Native twins. A task that changes a tab screen changes both.
- User-facing strings live in `shared/strings/en.json`, `ar.json`, `ha.json` and are generated with `npm run gen` in `shared/` (`npm run check` verifies). Arabic and Hausa wording for new keys must be reviewed by a speaker before release; do not machine-translate silently, mark them in the PR description.
- Text contrast is at least 4.5:1 on `bg`, `card`, `sheet` and `surface`; outlines at least 3:1.
- Honour `reduceGlass` and the system Reduce Transparency setting (`useGlassOn()`): the bar is solid then.
- Run in `mobile/`: `npx jest --ci <path>`, `npm run typecheck`, `npm run lint`. Known baseline failures that are not this plan's: `src/__tests__/config.test.ts`, `__tests__/app/account.test.tsx`.
- Work on a new branch from the current one; one commit per task.

## Review Focus

1. A saved theme family the app no longer knows (or a corrupt value) must load as Lapis, not crash. Test in Task 2.
2. Increase Contrast on with Lapis, light and dark: all text roles still pass 4.5:1. Test in Task 1.
3. A deep link or stale navigation state pointing at `/journey` or `/search` must open the screen without a tab-bar entry appearing, and must not crash. Test in Task 3.
4. Font scale 2.0 on a 320 pt wide phone: four tab labels stay on one line each and do not overlap. Test in Task 5.
5. Interface language Arabic (right-to-left): tab order mirrors and the active capsule sits under the right tab. Test in Task 5.

## File structure

| File | Change |
|---|---|
| `mobile/src/theme/palettes.ts` | Add `'lapis'` to `Family`; add `lapisLight`, `lapisDark`; register in `bases`; fallback family becomes `'lapis'` |
| `mobile/src/theme/settings.ts` | `VALID_FAMILIES` gains `'lapis'`; default `'lapis'`; persist version 4 and migration |
| `mobile/src/features/settings/options.ts` | Theme option "Lapis", listed first |
| `mobile/src/features/mvp.ts` (new) | The single list of hidden features |
| `mobile/src/ui/tabs/tabItems.ts` | Four tabs; `HIDDEN_TABS` |
| `mobile/app/(tabs)/learn.tsx` (new) | Learn tab route |
| `mobile/src/screens/learn/LearnNative.tsx`, `LearnSwift.tsx` (new) | Lessons, words and grammar, moved out of the Practice screen |
| `mobile/app/(tabs)/memorize.tsx`, `mobile/src/screens/practice/PracticeSwift.tsx` | Keep only the memorization half |
| `mobile/src/ui/tabs/FloatingTabBar.tsx` (renamed from `TabletTabBar.tsx`) | One floating glass bar for tablets and for phones without Liquid Glass |
| `mobile/src/ui/Glass.tsx` | Android chrome: translucent surface |
| `mobile/app/(tabs)/_layout.tsx` | Chooses native Liquid Glass bar or `FloatingTabBar`; hides non-MVP tabs |
| `shared/strings/{en,ar,ha}.json` | `tabToday`, `tabRead`, `tabLearn`, `tabMemorize`, `themeLapis` |

---

### Task 1: Lapis palette

**Files:**
- Modify: `mobile/src/theme/palettes.ts`
- Test: `mobile/src/theme/__tests__/contrast.test.ts`

**Interfaces:**
- Produces: `Family = 'lapis' | 'noor' | 'nightGold' | 'paper'`; `palette('lapis', dark, highContrast)` returns a full `Jariya`.

- [ ] **Step 1: Write the failing tests.** In `contrast.test.ts` add `['lapis', true]` and `['lapis', false]` to `variants`, add `'lapis'` to the family list in `'every family fills every new token'`, and add:

```ts
describe('lapis', () => {
  it('uses the prototype values', () => {
    const light = palette('lapis', false);
    expect(light.bg).toBe('#F4F2EC');
    expect(light.card).toBe('#FFFFFF');
    expect(light.ink).toBe('#141A33');
    expect(light.muted).toBe('#565C76');
    expect(light.cardBorder).toBe('#DDDEE7');
    expect(light.accent).toBe('#23389A');
    expect(light.gold).toBe('#C8922A');
    expect(light.goldFaint).toBe('#F7E9C4');
    const dark = palette('lapis', true);
    expect(dark.bg).toBe('#0D1230');
    expect(dark.card).toBe('#171D45');
    expect(dark.ink).toBe('#F1F2F8');
    expect(dark.muted).toBe('#B3B8D1');
    expect(dark.cardBorder).toBe('#2F3768');
    expect(dark.accent).toBe('#9DAEFF');
    expect(dark.gold).toBe('#E0B458');
  });
  it.each([false, true])('passes text contrast with Increase Contrast on (dark=%s)', (dark) => {
    const p = palette('lapis', dark, true);
    for (const fg of [p.ink, p.soft, p.muted, p.accent]) {
      for (const bg of [p.bg, p.card, p.sheet, p.surface]) {
        expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(contrast(p.tabActiveInk, p.tabActive)).toBeGreaterThanOrEqual(4.5);
  });
  it('falls back to lapis for an unknown family', () => {
    expect(palette('sand' as never, false).family).toBe('lapis');
  });
});
```

The existing test `'safely handles unknown or invalid families in palette()'` in `theme.test.tsx` expects Paper; change its expectation to `'lapis'`.

- [ ] **Step 2: Run** `npx jest --ci src/theme` — expected: the new lapis cases fail (`bases['lapis']` undefined).

- [ ] **Step 3: Add `lapisLight` and `lapisDark` as `FullBase` objects, register them in `bases`, and make `palette()` fall back to `'lapis'`.** Values (measured contrast in brackets where it matters):

| Token | Light | Dark |
|---|---|---|
| `bg` | `#F4F2EC` | `#0D1230` |
| `ink` | `#141A33` (15.3) | `#F1F2F8` (16.4) |
| `soft` | `#3D4460` (8.6) | `#D3D7E8` (12.8) |
| `muted` | `#565C76` (5.9) | `#B3B8D1` (9.3) |
| `accent`, `buttonFill`, `chipOn`, `tabActive` | `#23389A` (8.9) | `#9DAEFF` (8.7) |
| `buttonInk`, `tabActiveInk` | `#FFFFFF` | `#0D1230` |
| `card`, `sheet`, `glassTop`, `glassBottom`, `glassHighlight` | `#FFFFFF` | `#171D45` |
| `cardBorder`, `glassEdge`, `ringTrack`, `track` | `#DDDEE7` | `#2F3768` |
| `glassShadow` | `{ color: 'rgba(20, 26, 51, 0.08)', blur: 26, y: 8 }` | `null` |
| `gold`, `flame`, `goldBadge` | `#C8922A` | `#E0B458` |
| `goldText`, `flameText` | `#7A5610` (6.6 on card) | `#E0B458` (8.4 on card) |
| `goldFaint` | `#F7E9C4` | `#3A3114` |
| `stream2` | `#23389A` | `#9DAEFF` |
| `stream3` | `#7A5610` | `#E0B458` |
| `teal`, `tealInk` | `#141E5C` | `#C9D2FF` |
| `tealGraphic` | `#23389A` | `#9DAEFF` |
| `tealDeep` | `#141A33` | `#F1F2F8` |
| `tealOutline` | `#565C76` | `#B3B8D1` |
| `error` | `#B3261E` | `#F28B82` |
| `sky` (all four bands) | `#FFFFFF`, except `maghrib: '#F7E9C4'`, `night: '#E7EAF7'` | `#171D45` |
| `washes.practice` | `['#F4F2EC', '#E7EAF7']` | `['#0D1230', '#171D45']` |
| `washes.banner` | `['#FFFFFF', '#F7E9C4']` | `['#171D45', '#222A5C']` |
| `washes.progress` | `['#141E5C', '#23389A']` | `['#222A5C', '#3F56C8']` |
| `washes.reflect` | `['#FFFFFF', '#E7EAF7']` | `['#171D45', '#222A5C']` |

Gold `#C8922A` is 2.8:1 on white: it is for marks and fills only, never text. Text uses `goldText`.

- [ ] **Step 4: Run** `npx jest --ci src/theme` — expected: all pass. If the shared `'glassShadow'` or `'spot values'` tests assume three families, extend them rather than loosen them.

- [ ] **Step 5: Commit** — `feat(mobile): Lapis and lamp gold palette`

---

### Task 2: Lapis is the default theme

**Files:**
- Modify: `mobile/src/theme/settings.ts`, `mobile/src/features/settings/options.ts`, `shared/strings/en.json`, `ar.json`, `ha.json`
- Test: `mobile/src/theme/__tests__/theme.test.tsx`, `mobile/__tests__/app/settings.test.tsx`

**Interfaces:**
- Consumes: `Family` with `'lapis'` (Task 1).
- Produces: `VALID_FAMILIES = ['lapis', 'noor', 'nightGold', 'paper']`; `migrateTheme(state: unknown, version: number)`; persist `version: 4`.

- [ ] **Step 1: Write the failing tests** in `theme.test.tsx` (rename the `'paper default'` block to `'lapis default'`):

```ts
it('the default theme is lapis', () => {
  expect(useThemeSettings.getInitialState().family).toBe('lapis');
});
it('moves a saved Paper to Lapis once, at version 4', () => {
  expect(migrateTheme({ family: 'paper', haptics: false }, 3)).toEqual({ family: 'lapis', haptics: false });
  expect(migrateTheme({ family: 'paper' }, 4)).toEqual({ family: 'paper' });
});
it('keeps Noor and Night & Gold', () => {
  expect(migrateTheme({ family: 'noor' }, 3)).toEqual({ family: 'noor' });
  expect(migrateTheme({ family: 'nightGold' }, 3)).toEqual({ family: 'nightGold' });
});
it('loads an unknown or missing family as Lapis', () => {
  expect(migrateTheme({ family: 'sand' }, 3)).toEqual({ family: 'lapis' });
  expect(migrateTheme({ family: 42 }, 4)).toEqual({ family: 'lapis' });
  expect(migrateTheme(null, 1)).toEqual({ family: 'lapis' });
});
```

Update the existing `'migrates legacy Sand to Paper…'` test to expect `'lapis'`. In `settings.test.tsx` add: the theme picker lists Lapis first and choosing Paper sets `family` to `'paper'`.

- [ ] **Step 2: Run** `npx jest --ci src/theme __tests__/app/settings.test.tsx` — expected: new cases fail.

- [ ] **Step 3: Implement.** `migrateTheme`, the store default, `setFamily`'s fallback and `merge`'s fallback all use `'lapis'`. Add `{ value: 'lapis', label: copy.themeLapis }` first in `options.ts` (string "Lapis" in `en.json`; run `npm run gen` in `shared/`). Check `mobile/src/screens/settings/SettingsSwift.tsx` and `mobile/app/settings.tsx` read the options list rather than naming families; if either names them, add Lapis there too.

- [ ] **Step 4: Run** the same jest command, then `npm run check` in `shared/` — expected: pass.

- [ ] **Step 5: Commit** — `feat(mobile): Lapis is the default theme`

---

### Task 3: Hide the non-MVP features

**Files:**
- Create: `mobile/src/features/mvp.ts`
- Modify: `mobile/src/ui/tabs/tabItems.ts`, `mobile/app/(tabs)/_layout.tsx`, and each entry point found in Step 3
- Test: `mobile/src/features/__tests__/mvp.test.ts` (new), `mobile/__tests__/app/tabs-layout.test.tsx`

**Interfaces:**
- Produces:

```ts
// mobile/src/features/mvp.ts
export type MvpFeature = 'journey' | 'search' | 'family' | 'quranLock' | 'algorithmLab' | 'playground';
/** Features that exist in the code but have no way in during the MVP. */
export const HIDDEN: ReadonlySet<MvpFeature>;   // all six
export function inMvp(feature: MvpFeature): boolean;
// mobile/src/ui/tabs/tabItems.ts
export const HIDDEN_TABS: readonly ('journey' | 'search')[];
```

- [ ] **Step 1: Write the failing tests.** `mvp.test.ts`: `inMvp` is false for each of the six names. In `tabs-layout.test.tsx` replace the "six triggers and a search role" case:

```ts
it('shows four tabs and hides Journey and Search', async () => {
  await renderRouter(routes, { initialUrl: '/today' });
  const { triggers } = await tabs();
  const shown = triggers.filter((t) => !t.props.hidden).map((t) => t.props.name);
  expect(shown).toEqual(['today', 'read', 'learn', 'memorize']);
  const hidden = triggers.filter((t) => t.props.hidden).map((t) => t.props.name);
  expect(hidden).toEqual(['journey', 'search']);
});
it('still opens a hidden tab from a link, without crashing', async () => {
  await renderRouter(routes, { initialUrl: '/journey' });
  expect(await screen.findByText('Journey screen')).toBeTruthy();
});
```

Add `"(tabs)/learn"` and `"(tabs)/journey"` stub routes to the test's `routes`.

- [ ] **Step 2: Run** `npx jest --ci src/features/__tests__/mvp.test.ts __tests__/app/tabs-layout.test.tsx` — expected: fail.

- [ ] **Step 3: Implement.**
  - `mvp.ts` as above.
  - `tabItems.ts`: `TabItem['name']` becomes `'today' | 'read' | 'learn' | 'memorize'`; `TAB_ITEMS` in that order with labels from `copy.tabToday` ("Today"), `copy.tabRead` ("Read"), `copy.tabLearn` ("Learn"), `copy.tabMemorize` ("Memorize") as getters, like `SEARCH_TAB.label`. Learn icon: `sf: 'graduationcap'`, `sfSelected: 'graduationcap.fill'`, `md: 'school'`, `icon`: reuse an existing `IconName` (check `mobile/src/ui/icons.tsx`; add a line icon only if none fits). Memorize keeps `sparkles` / `auto_awesome` / `sparkle`.
  - `_layout.tsx`: render `<NativeTabs.Trigger name={n} hidden />` for each of `HIDDEN_TABS`; drop the search-role trigger. In the JS `Tabs` branch render `<Tabs.Screen name={n} options={{ href: null }} />` for them.
  - Entry points: run `grep -rnE "'/journey|'/search|/family|/quran-lock|/algorithm-lab|playground" mobile/app mobile/src --include=*.tsx --include=*.ts | grep -v __tests__` and wrap each button, row or link that leads to a hidden feature in `inMvp(...)`. Do not delete routes or screens. `config.quranLockEnabled` stays as is; Quran lock needs both.

- [ ] **Step 4: Run** `npx jest --ci` (whole suite: gated rows have tests that will need the same gate) and `npm run typecheck` — expected: only the two baseline failures.

- [ ] **Step 5: Commit** — `feat(mobile): four tabs; Journey, Search and family features hidden for the MVP`

---

### Task 4: Learn tab

**Files:**
- Create: `mobile/app/(tabs)/learn.tsx`, `mobile/src/screens/learn/LearnNative.tsx`, `mobile/src/screens/learn/LearnSwift.tsx`
- Modify: `mobile/app/(tabs)/memorize.tsx`, `mobile/src/screens/practice/PracticeSwift.tsx`, `mobile/src/features/guest/GuestTabs.tsx`
- Test: `mobile/__tests__/app/learn.test.tsx` (new), `mobile/__tests__/app/memorize.test.tsx`, `practice-swift.test.tsx`, `memorize-swift.test.tsx`

**Interfaces:**
- Consumes: `learn` tab name (Task 3).
- Produces: `LearnNative()`, `LearnSwift()`, `GuestLearn()`; default export `Learn` in `app/(tabs)/learn.tsx` choosing guest / Swift / native exactly as `memorize.tsx` does today.

This task moves components; it does not restyle them (Stage 4 does).

- [ ] **Step 1: Write the failing tests.** `learn.test.tsx`, modelled on `memorize.test.tsx`'s mocks:

```ts
it('shows lessons, word practice and the grammar switch under the title Learn', ...);
  // expects: header 'Learn'; LessonsSection content; PracticeRows rows; Segmented with copy.practiceWords / copy.practiceGrammar
it('shows grammar topics when Grammar is chosen', ...);
it('shows the guest preview to a guest', ...);
```

In `memorize.test.tsx` add: the Memorize tab has title "Memorize", shows the target card, summary chips, Quran sky and review button, and no longer shows lessons or word rows.

- [ ] **Step 2: Run** `npx jest --ci __tests__/app/learn.test.tsx __tests__/app/memorize.test.tsx` — expected: fail.

- [ ] **Step 3: Implement.**
  - `LearnNative`: from `MemorizeNative`, take `TodaysPracticeHero`, the Words | Grammar `Segmented`, `GrammarHome`, `LessonsSection`, `VocabHeader`, `PracticeRows`, with the same error and no-learner states. Title `copy.tabLearn`.
  - `MemorizeNative`: keep `SummaryChips`, `TargetCard`, the sky and `ReviewButton`. Title `copy.tabMemorize`. Remove the `usePracticeSide` (`mobile/src/state/practiceSide.ts`) switch from it; `LearnNative` owns it now.
  - `LearnSwift`: the current body of `PracticeSwift` (it already holds only lessons, words and grammar), with the new title. `mobile/src/screens/practice/MemorizeSwift.tsx` already is the memorization half in SwiftUI (progress, counts, target, star sky, review button; tested by `memorize-swift.test.tsx`): make `app/(tabs)/memorize.tsx` render `<MemorizeSwift />` on iOS, and find and update whatever route passes it `showBack` today so memorization is not reachable twice.
  - `GuestLearn`: `GuestPractice`'s body with the Learn title; `GuestPractice` keeps the memorize wording.

- [ ] **Step 4: Run** `npx jest --ci __tests__/app src/screens src/features/guest` and `npm run typecheck` — expected: pass apart from the baseline.

- [ ] **Step 5: Commit** — `feat(mobile): Learn tab holds lessons, words and grammar; Memorize holds memorization`

---

### Task 5: Floating glass tab bar on phones

**Files:**
- Rename: `mobile/src/ui/tabs/TabletTabBar.tsx` → `FloatingTabBar.tsx`, and `mobile/src/ui/tabs/__tests__/tablettabbar.test.tsx` → `floatingtabbar.test.tsx`
- Modify: `mobile/src/ui/Glass.tsx`, `mobile/app/(tabs)/_layout.tsx`, `mobile/src/ui/NowPlaying.tsx` (only if `useTabContentInset` assumes the system bar)
- Test: `mobile/src/ui/tabs/__tests__/floatingtabbar.test.tsx`, `mobile/src/ui/__tests__/glass.test.tsx`, `mobile/__tests__/app/tabs-layout.test.tsx`

**Interfaces:**
- Consumes: `TAB_ITEMS`, `HIDDEN_TABS` (Task 3).
- Produces: `FloatingTabBar(props: BottomTabBarProps)`; `Glass kind="chrome"` on Android paints `backgroundColor: withAlpha(j.card, 0.9)` with the theme's edge and shadow when glass is on.

Which bar draws where:

| Device | Bar |
|---|---|
| iPhone, iOS 26+, glass on | `NativeTabs` (system Liquid Glass), as today |
| iPhone before iOS 26, or Reduce Transparency / `reduceGlass` | `FloatingTabBar` (blur on iOS; solid when glass is off) |
| Android phone | `FloatingTabBar`, translucent surface, no live blur |
| Tablet | `FloatingTabBar`, as today |

- [ ] **Step 1: Write the failing tests.**

```ts
// floatingtabbar.test.tsx
it('draws four tabs and no search button when search is hidden', ...);
  // expects four tab buttons by accessibility label; queryByLabelText(copy.search) is null
it('marks the current tab selected for assistive tech', ...);            // accessibilityState.selected
it('keeps each label on one line at font scale 2 on a 320 pt screen', ...);
  // mock useWindowDimensions { width: 320, fontScale: 2 }; each label has numberOfLines 1 and maxFontSizeMultiplier <= MAX_FONT_SCALE (2, from mobile/src/theme/type.ts); each tab has flex 1 and minWidth 0
it('mirrors tab order in a right-to-left interface', ...);
  // I18nManager.isRTL = true: the bar row uses flexDirection 'row' (RN mirrors it); no hard-coded left/right offsets on the capsule (assert styles use start/end or none)

// glass.test.tsx
it('paints a translucent card surface for chrome on Android', ...);       // Platform.OS 'android', glass on → backgroundColor rgba of j.card at 0.9, no BlurView
it('paints a solid surface when glass is reduced', ...);                  // reduceGlass true → j.surface

// tabs-layout.test.tsx
it('uses the floating bar on an Android phone', ...);                     // Platform.OS 'android', width 390 → getByTestId('floating-tab-bar'), NativeTabs not rendered
it('uses the system bar on iOS with Liquid Glass', ...);                  // isLiquidGlassAvailable true → NativeTabs rendered
```

- [ ] **Step 2: Run** `npx jest --ci src/ui __tests__/app/tabs-layout.test.tsx` — expected: fail.

- [ ] **Step 3: Implement.**
  - Rename the component and its `testID` to `floating-tab-bar`; skip the round Search button when `HIDDEN_TABS` includes `'search'`; use the screen margin from `useLayout()` on phones too.
  - `Glass.tsx` `ChromeGlass`: split the current `!glassOn || Platform.OS !== 'ios'` guard: glass off → `SolidChrome`; Android with glass on → the same frame with `backgroundColor: withAlpha(j.card, 0.9)` (import `withAlpha` from `../theme/contrast`). Keep the comment about why Android has no live blur.
  - `_layout.tsx`: `const native = Platform.OS === 'ios' && glass && !isTablet` (where `glass` is `useLiquidGlass()`, so Reduce Transparency also leaves the native path). Otherwise the existing JS `Tabs` branch with `FloatingTabBar` and the floating `NowPlaying`.
  - Screen bottom padding: confirm `useTabContentInset()` returns the floating bar's height plus gap in the JS-tabs branch on phones (it does for tablets); extend it if it keys off `isTablet`.

- [ ] **Step 4: Run** `npx jest --ci`, `npm run typecheck`, `npm run lint` — expected: only the two baseline failures.

- [ ] **Step 5: Check on a device.** `npm start`, open on an Android phone and an iPhone: with Lapis light and dark, scroll Read behind the bar (last surah row clears the bar), start audio (the Now Playing pill sits above the bar, not over it), switch Reduce glass on in Settings (bar turns solid). Note anything that fails in the PR; do not tick this step from tests alone.

- [ ] **Step 6: Commit** — `feat(mobile): floating glass tab bar on phones`

---

## After this plan

The app looks like the prototype's shell around the old screen interiors. Stage 2 (Today, Daily Portion, Done) is planned next, against the code as merged.
