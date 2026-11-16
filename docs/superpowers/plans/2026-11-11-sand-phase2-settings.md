# Sand Phase 2: Settings — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the Settings tab in the Sand look (spec §6.6): the Share Jariya banner, four grouped cards of `Row`s with gold icons, the Appearance controls inline, and a pushed Profile screen that holds the account tools and Sign out.

**Architecture:** `app/(tabs)/settings.tsx` becomes a `LargeTitle` over one `Column wide` of `Card`s built from a declarative row table; rows that have no feature yet are rendered by the same `Row` with a `comingSoon` flag. Account tools move to a new `app/account/profile.tsx` (`AccountSection` + Sign out), release notes to `app/account/whats-new.tsx`. `SettingsGroup`/`SettingsRow` take the Sand metrics so the Profile screen matches.

**Tech Stack:** Expo SDK 58, expo-router 58, `react-native` `Share`, the Sand components (`Card`, `Row`, `SandButton`, `Column`), `SegmentedControl`, `SfSymbol`.

**Spec:** `docs/superpowers/specs/2026-11-11-sand-redesign-design.md` — §6.6 (and its Phase 2 rulings), §4.1–4.3, §5, §7.

## Global Constraints

Those of the Phase 1c plan apply unchanged (Expo Go only; tokens only; contrast 4.5:1 / 3:1; copy in `copy.ts`; no `prettier --write`; RNTL v14; the gate; commit trailer and author identity; never stage `supabase/config.toml`; no component named after a JS global).

## Review Focus

1. Sign out from Today → Settings → Profile leaves no signed-in screen on the stack (the existing `settings.test` invariant, now one screen deeper). — Task 3 test.
2. A "Coming soon" row is not announced as a button and cannot be pressed; VoiceOver reads "Notifications, Coming soon". — Task 1 test (`Row` `comingSoon`).
3. Share: `Share.share` rejects (user dismissed, or unavailable) → no error card, no crash. — Task 3 test.
4. The Appearance segmented control changes the system scheme and the bar colours at once (Phase 1b's `useAppearanceSync`); the row keeps 4.5:1 for its label in all palettes. — Task 3 test re-asserts `Appearance.setColorScheme` after a press.
5. Daily reading goal without an active learner (first launch, `/v1/me` failed): the row is disabled, not a crash on `undefined` id. — Task 3 test.

---

### Task 1: `Row` gains `comingSoon`; `SettingsGroup`/`SettingsRow` take the Sand metrics; copy

**Files:**
- Modify: `mobile/src/ui/sand/Row.tsx`, `mobile/src/ui/SettingsGroup.tsx`, `mobile/src/copy.ts`
- Test: `mobile/src/ui/sand/__tests__/components.test.tsx`, `mobile/src/ui/__tests__/settingsrow.test.tsx`

**Interfaces:**
- `Row` props add `comingSoon?: boolean`: when true the subtitle is `copy.comingSoon` ("Coming soon"), label and icon use `j.muted`, there is no chevron, `onPress` is ignored, the wrapper is a `View` with `accessible accessibilityLabel="<label>, Coming soon"`.
- `SettingsGroup`: the card is `Card` (24 radius, `card`/`cardBorder`), the title `font.uiMedium` 14 in `j.soft` at 24 pt margin; `SettingsRow`: min height 56, label `font.ui` 17, hint `font.ui` 14 `j.muted`, divider at left 54 like `Row` (replaces the full-width separator). Public props unchanged.
- `copy.ts` adds: `comingSoon: 'Coming soon'`, `settingsReading: 'Reading'`, `settingsCommunity: 'Community'`, `settingsAboutGroup: 'About Jariya'`, `settingsProfileGroup: 'Profile'`, `shareBannerTitle: 'Share Jariya'`, `shareBannerBody: 'Invite your family and friends to read with you.'`, `shareButton: 'Share'`, `shareMessage: 'I read the Qur’an with Jariya, a free app with no ads, built as a waqf. Read with me.'`, `settingsReader: 'Reader'`, `settingsReaderHint: 'Font size, translation, playback'`, `settingsDailyGoal: 'Daily reading goal'`, `settingsCounter: 'Reading counter'`, `settingsCompletion: 'Qur’an completion'`, `settingsNotifications: 'Notifications'`, `settingsDownloads: 'Downloads'`, `settingsLanguage: 'Language'`, `settingsLanguageHint: 'System: English'`, `settingsFeedback: 'Feedback'`, `settingsFeedbackHint: 'Join our community'`, `settingsContact: 'Contact us'`, `settingsContactHint: 'Private support'`, `settingsRate: 'Rate app'`, `settingsShare: 'Share app'`, `settingsWhatsNew: 'What’s new'`, `settingsPrivacy: 'Privacy policy'`, `settingsTerms: 'Terms of service'`, `settingsAcknowledgements: 'Acknowledgements'`, `settingsProfile: 'Profile'`, `settingsProfileHint: 'Your account and data'`, `settingsFamily: 'Family'`, `whatsNewTitle: 'What’s new'`.

- [ ] **Step 1: Failing tests** — `components.test.tsx`: `it('Row comingSoon: muted, not a button, reads "Notifications, Coming soon"')` (no `getByRole('button')`; `getByLabelText('Notifications, Coming soon')`; label colour `j.muted`; `contrast(j.muted, j.card) >= 4.5` in sand light and dark). `settingsrow.test.tsx`: `it('uses the Sand metrics')` — row min height 56, label fontFamily `font.ui`, the group's card has `borderRadius 24`.
- [ ] **Step 2: Run** `npx jest src/ui/sand/__tests__/components.test.tsx src/ui/__tests__/settingsrow.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same — PASS; `npx jest src/features/account __tests__/app/account.test.tsx` still PASS.
- [ ] **Step 5: Commit** `feat(mobile): Row comingSoon; settings rows take the Sand metrics`

---

### Task 2: The Profile and What's new screens

**Files:**
- Create: `mobile/app/account/profile.tsx`, `mobile/app/account/whats-new.tsx`, `mobile/src/features/account/whatsNew.ts`
- Modify: `mobile/app/_layout.tsx` (register `account/profile`, `account/whats-new` inside the signed-in group), `mobile/app/(tabs)/settings.tsx` (remove `confirmSignOut` and the Sign out button — they move)
- Test: `mobile/__tests__/app/account.test.tsx` (the account-tool tests open `/account/profile`), `mobile/__tests__/app/settings.test.tsx` (sign-out tests go Settings → Profile → Sign out), new `mobile/__tests__/app/whats-new.test.tsx`

**Interfaces:**
- `whatsNew.ts`: `export const WHATS_NEW: readonly { title: string; items: readonly string[] }[]` — four sections in this order: "The native layer", "New look: Sand", "Daily session", "Root words", each 3–4 one-line items paraphrased from `mobile/README.md` (no dates, no commit ids).
- `profile.tsx`: `LargeTitle title={copy.settingsProfile}` with a Back `top` row (reuse the pattern in `app/family/index.tsx`); body = `<AccountSection/>` then the Sign out button exactly as it was in `settings.tsx` (`confirmSignOut` moves here).
- `whats-new.tsx`: `LargeTitle title={copy.whatsNewTitle}` + Done like `about.tsx`; one `Card` per section with a `font.display` 22 title and `font.ui` 17 items, in a `Column wide`.

- [ ] **Step 1: Failing tests** — `whats-new.test.tsx`: renders the four section titles and the first item of each; `account.test.tsx`: change every `initialUrl: '/settings'` whose test presses Download / Withdraw / Delete to `'/account/profile'` and add `'account/profile': Profile` to its routes; `settings.test.tsx`: `confirmSignOut()` first presses `getByRole('button', { name: /Profile/ })` (the row) then Sign out; "opens Settings from the profile button" asserts the `Share Jariya` text instead of Sign out; routeNames assertion adds `'account/profile'` to the screens that must be gone.
- [ ] **Step 2: Run** `npx jest __tests__/app/account.test.tsx __tests__/app/settings.test.tsx __tests__/app/whats-new.test.tsx` — Expected: FAIL (routes missing).
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS (the Settings tab still shows the old groups for now; that is Task 3).
- [ ] **Step 5: Commit** `feat(mobile): Profile and What's new screens; account tools and Sign out move under Profile`

---

### Task 3: The Settings tab

**Files:**
- Modify: `mobile/app/(tabs)/settings.tsx`
- Create: `mobile/src/features/settings/ShareBanner.tsx`, `mobile/src/features/settings/share.ts`
- Test: `mobile/__tests__/app/settings.test.tsx`, `mobile/__tests__/app/navigation.test.tsx` (Family row still opens `/family`), new `mobile/__tests__/app/settings-screen.test.tsx`

**Interfaces:**
- `share.ts`: `export async function shareJariya(): Promise<void>` — `Share.share({ message: copy.shareMessage })` inside try/catch; errors are swallowed (`haptics.warn()` on failure).
- `ShareBanner`: a `Card` tinted with `j.washes.banner[0]` (fallback `j.card`), title `font.display` 22 `j.ink`, body `font.ui` 15 `j.soft`, a `SandButton variant="filled" label={copy.shareButton} onPress={shareJariya}`; `testID="share-banner"`.
- `settings.tsx` body, in a `Column wide` with `gap: 16`:
  1. `ShareBanner`
  2. `Card` + section title `copy.settingsReading`: rows Reader (`book`, hint `settingsReaderHint`, `router.push('/reader/settings')`), Daily reading goal (`target`, `router.push({ pathname: '/family/daily-goal', params: { id: activeId } })`, `comingSoon` is **not** used; when `activeId` is null the row renders without `onPress`), Reading counter (`star`, comingSoon), Qur'an completion (`check`, comingSoon), Notifications (`bell`, comingSoon), Downloads (`download`, comingSoon), Language (`language`, hint `settingsLanguageHint`, comingSoon), then Theme (`palette`) with the `SegmentedControl` (FAMILIES) under it, Appearance (`mode`) with the `SegmentedControl` (APPEARANCES) under it, Reduce glass (`glass`, trailing `Switch`) — the last three exactly as they are today, re-homed.
  3. `copy.settingsCommunity`: Feedback (`people`, hint, comingSoon), Contact us (`mail`, hint, comingSoon).
  4. `copy.settingsAboutGroup`: Rate app (`heart`, comingSoon), Share app (`share`, `shareJariya`), What's new (`sparkle`, `/account/whats-new`), Privacy policy (`lock`, `/account/privacy`), Terms of service (`file`, comingSoon), Acknowledgements (`info`, `/account/about`).
  5. `copy.settingsProfileGroup`: Profile (`person`, hint, `/account/profile`), Family (`profiles`, `router.navigate('/family')`).
  A section title is `font.uiMedium` 14 `j.soft`, 24 pt margin, above its card. The last row of each card passes `last`.

- [ ] **Step 1: Failing tests** — `settings-screen.test.tsx` (renderRouter with the settings routes, `jest.spyOn(Share, 'share')`):
  - `it('shows the banner, the four groups and every row in order')` — asserts the section titles and the 21 row labels appear in document order (`getAllByRole` is not ordered: compare `screen.getAllByText(/./)` indices of the labels).
  - `it('Share in the banner and the Share app row open the share sheet with the copy')` — `Share.share` called with `{ message: copy.shareMessage }` twice.
  - `it('a dismissed share sheet is not an error')` — `Share.share` rejects → no `alert` role, screen still there.
  - `it('coming-soon rows are not buttons')` — `queryByRole('button', { name: 'Notifications' })` null; `getByLabelText('Notifications, Coming soon')`.
  - `it('Daily reading goal opens the active learner's sheet, and is inert without one')`.
  - `it('Appearance → Dark pushes the scheme to UIKit')` — `Appearance.setColorScheme` called with `'dark'` after pressing Dark.
  - `it('Reader opens the reader settings sheet')` — pathname `/reader/settings`.
  `settings.test.tsx`: "switches theme, appearance and reduce glass" unchanged in intent (controls still present).
- [ ] **Step 2: Run** `npx jest __tests__/app/settings-screen.test.tsx __tests__/app/settings.test.tsx __tests__/app/navigation.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS; then the full gate.
- [ ] **Step 5: Commit** `feat(mobile): the Settings tab in Sand — Share banner, grouped rows, Appearance inline`

---

### Task 4: Notes

- [ ] `mobile/README.md`: a "## Settings (phase 2)" section — where things moved (Sign out and account tools under Profile; What's new), what "Coming soon" means, and that Share has no store link yet.
- [ ] Full gate; commit `docs(mobile): Settings in the README`.
