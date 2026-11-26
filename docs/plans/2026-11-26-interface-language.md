# Interface Language — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Learner can choose any of the ~50 Interface Languages on the very first screen and later in Settings, and the Expo client renders its interface text, plurals and layout direction in that language.

**Architecture:** Every interface string lives once in `shared/strings/<code>.json` as ICU MessageFormat. A Node generator validates the files and writes TypeScript for `mobile/` and ARB files for `app/` (Flutter's `gen-l10n` reads ARB natively; wiring the Flutter UI is a later plan, per ADR 0005). In `mobile/`, `src/copy.ts` keeps its current shape and call sites but becomes a thin adapter over a `t()` function, so the 151 files that import `copy` do not change.

**Tech Stack:** Node 22 (generator, `node:test`), `intl-messageformat` + `@formatjs/intl-pluralrules` polyfill (Hermes lacks `Intl.PluralRules`), `expo-localization`, `expo-updates` (`reloadAsync` after a direction change), zustand persist, jest-expo.

**Spec:** `CONTEXT.md` (Interface Language, Translation, Learner, Account), `docs/adr/0003-two-clients-share-tokens-and-strings.md`, `docs/adr/0005-expo-client-ships-first.md`, and the decisions below.

## Global Constraints

- Language set: Apple's interface languages plus Hausa, Yoruba, Swahili, Somali, Persian, Pashto. Exact list in Task 1.
- Interface Language is separate from Translation. Choosing an Interface Language never changes the Translation in this plan (the suggestion is a later plan).
- Interface Language belongs to a Learner and defaults to the Account's.
- RTL with full mirroring: `ar`, `ur`, `fa`, `ps`, `he`.
- Protected terms (Khatmah, Hifz, ayah, ayat, surah, juz, Qur’an, Mushaf, tajweed, Assalamu alaykum) use a fixed per-language rendering, never a free translation.
- Reviewed by native speakers: `ha`, `ar`, `ur`, `id`, `tr`, `fr`. Every other non-English language shows a "Beta" label.
- A language appears in the picker only when `en` or coverage ≥ `0.9` (`MIN_COVERAGE`).
- Numbers use Western digits in every language (`-u-nu-latn`), so they match `src/format.ts`.
- Existing installs (welcome already done) are not interrupted: with no saved choice they stay on `en`.
- No hand-copied strings in generated files; CI fails if generated output is stale.
- Work on branch `feat/interface-language`. `main` has unrelated uncommitted changes (`README.md`, `app/assets/legal/privacy_policy.md`, `app/lib/features/info/info_screens.dart`): never `git add -A`; add only the paths each task names.

## Review Focus

1. **Device locale with a region we don't list** (`pt-AO`, `es-419`, `zh-HK`, `en-NG`, `ha-Latn-NG`) should preselect the nearest language (`pt-PT`, `es`, `zh-Hant`, `en`, `ha`) and never show an empty selection. Test: Task 4.
2. **A broken translation** (bad ICU syntax, missing or renamed placeholder) should be rejected by the generator, and if one ships anyway, `t()` should fall back to English for that key, never throw. Tests: Tasks 1 and 2.
3. **Arabic plurals** (0, 1, 2, 3–10, 11–99, 100+) should choose the right form, because English-shaped `n === 1` logic is gone. Test: Task 2.
4. **Switching Learner** on a shared family phone should switch the interface to that Learner's language, or to the Account's language if the Learner has none. Test: Task 4.
5. **Switching LTR ↔ RTL** should flip the whole layout after one restart, and declining the restart should keep the choice so it applies at the next launch. Test: Task 5.

---

## File structure

```
shared/strings/en.json              source of truth (nested; leaves are ICU strings or string arrays)
shared/strings/<code>.json          partial translations, same shape
shared/strings/languages.json       language list (code, name, nativeName, rtl, reviewed)
shared/strings/protected-terms.json term → { code: rendering }
shared/scripts/strings.mjs          flatten / validate / generate; CLI with --check
shared/scripts/strings.test.mjs     node:test
mobile/src/i18n/generated/catalog.ts        MessageKey union, languages + coverage, loaders
mobile/src/i18n/generated/messages/<code>.ts flat Record<string,string>
mobile/src/i18n/format.ts           formatMessage()
mobile/src/i18n/language.ts         resolveDeviceLanguage(), isRtl(), visibleLanguages()
mobile/src/i18n/store.ts            useInterfaceLanguage, currentLanguage(), t(), useT()
mobile/src/i18n/direction.ts        applyDirection()
mobile/src/copy.ts                  adapter: same exported shape, every entry calls t()
mobile/app/language.tsx             picker screen
app/lib/l10n/generated/app_<code>.arb
.github/workflows/ci-strings.yml
```

---

### Task 1: Shared string source and generator

**Files:**
- Create: `shared/strings/en.json` (seed with three keys for now; Task 3 fills it), `shared/strings/languages.json`, `shared/strings/protected-terms.json`, `shared/scripts/strings.mjs`, `shared/scripts/strings.test.mjs`, `shared/package.json` (`"type": "module"`, devDependency `@formatjs/icu-messageformat-parser`, script `"test": "node --test scripts"`, `"gen": "node scripts/strings.mjs"`, `"check": "node scripts/strings.mjs --check"`).

**Interfaces:**
- Produces (from `shared/scripts/strings.mjs`):
  - `flatten(tree: object): Record<string, string>`. Nested keys join with `.`, array items become `.0`, `.1`, ….
  - `placeholders(message: string): string[]`: sorted argument names from the ICU AST, including `plural` and `select` arguments.
  - `validateLocale(enFlat, locFlat, code, protectedTerms): string[]`: error strings, empty when valid.
  - `coverage(enFlat, locFlat): number` from 0 to 1.
  - `generate(root: string): Record<string, string>`: output path relative to repo root → file contents.
  - CLI: without flags it writes the files; with `--check` it exits 1 and lists the paths when any file on disk differs.
- Produces (generated TS, `mobile/src/i18n/generated/catalog.ts`):
  - `export type LanguageCode = 'en' | 'ar' | …`
  - `export type MessageKey = 'search' | …`
  - `export interface Language { code: LanguageCode; name: string; nativeName: string; rtl: boolean; reviewed: boolean; coverage: number }`
  - `export const languages: readonly Language[]`
  - `export const loaders: Record<LanguageCode, () => Record<string, string>>`, which uses a static `require('./messages/<code>')` per code so Metro can bundle it.
- Produces (ARB): `app/lib/l10n/generated/app_<code>.arb`, where `-` in the code becomes `_` and `.` in a key becomes `_` (for example `quranLockTamper_usage_access_revoked`, `quranLockDisclosure_0`), plus `"@@locale"`.

`languages.json` codes, in this order: `en ar bn ca zh-Hans zh-Hant hr cs da nl fi fr de el gu he hi hu id it ja kn ko ms ml mr nb or pl pt-BR pt-PT pa ro ru sk es sv ta te th tr uk ur vi ha yo sw so fa ps`. Set `rtl: true` for `ar he ur fa ps`. Set `reviewed: true` for `en` only. The six priority languages flip to `true` once a native speaker has signed off.

- [ ] **Step 1: Write failing tests** in `shared/scripts/strings.test.mjs`:
  - `flatten({a:{b:'x'}, l:['p','q']})` deep-equals `{'a.b':'x','l.0':'p','l.1':'q'}`.
  - `placeholders('{n, plural, one {# day} other {# days}} for {name}')` deep-equals `['n','name']`.
  - `validateLocale` returns errors for: a key missing from `en` (`unknown key "x"`), an ICU parse error (message contains the key), a placeholder mismatch (`en` has `{name}`, the locale has `{nom}`), and `en` containing `Khatmah` while the `ha` string lacks protected rendering `Khatma`. It returns `[]` for a valid partial locale.
  - `coverage({a:'1',b:'2'},{a:'x'})` === `0.5`.
  - `generate(fixtureRoot)` for a fixture with `en` + `ar` output contains `mobile/src/i18n/generated/catalog.ts` with `export type MessageKey = 'a.b' | 'l.0' | 'l.1'`, `app/lib/l10n/generated/app_ar.arb` with key `a_b`, and `catalog.ts` lists `ar` with `rtl: true`.
  - `generate` throws when any locale has validation errors, and the message names the file.
- [ ] **Step 2:** `cd shared && npm install && npm test` → FAIL (module not found).
- [ ] **Step 3: Implement `shared/scripts/strings.mjs`.** Parse with `@formatjs/icu-messageformat-parser`'s `parse`, then walk the AST for argument names. Locales are every `shared/strings/*.json` except `languages.json` and `protected-terms.json`. A language listed in `languages.json` without a file has coverage 0 and an empty messages module. Generated files start with `// Generated by shared/scripts/strings.mjs. Do not edit.`
- [ ] **Step 4:** `cd shared && npm test` → PASS. Then run `node scripts/strings.mjs` and `node scripts/strings.mjs --check`; the check exits 0.
- [ ] **Step 5: Commit** `shared/ mobile/src/i18n/generated/ app/lib/l10n/generated/` with the message `feat(strings): shared ICU string source and TS/ARB generator`.

### Task 2: `formatMessage` runtime in mobile

**Files:**
- Modify: `mobile/package.json` (add `intl-messageformat`, `@formatjs/intl-pluralrules`, `@formatjs/intl-locale`, `@formatjs/intl-getcanonicallocales` via `npx expo install`).
- Create: `mobile/src/i18n/polyfills.ts`, `mobile/src/i18n/format.ts`, `mobile/src/i18n/__tests__/format.test.ts`.
- Modify: `mobile/app/_layout.tsx`. Its first import becomes `import '../src/i18n/polyfills';`.

**Interfaces:**
- Consumes: `LanguageCode`, `MessageKey`, `loaders` from Task 1.
- Produces: `formatMessage(code: LanguageCode, key: MessageKey, params?: Record<string, string | number>): string`.

Fallback chain: `code` → base language (`pt-BR` → `pt` only if listed, otherwise skip) → `en`. If the key is missing everywhere, return the key itself and `console.warn` once per key in `__DEV__`. If an ICU format throws for a locale, fall back to `en` for that call. Cache compiled `IntlMessageFormat` per `code+key`. Numbers format with locale `` `${code}-u-nu-latn` ``. `polyfills.ts` loads each `@formatjs` polyfill only when its `shouldPolyfill()` says so, plus locale data for every code in `languages`.

- [ ] **Step 1: Failing tests:**
  - With the generated test fixtures stubbed via `jest.mock('../generated/catalog')`: `formatMessage('ar','days',{n})` returns the `zero`/`one`/`two`/`few`/`many`/`other` form for `n` = 0, 1, 2, 3, 11, 100 respectively.
  - `formatMessage('fr','onlyInEnglish')` returns the English text.
  - A deliberately broken `fr` message (`'{n, plural, one {'`) returns English and does not throw.
  - `formatMessage('ar','count',{n:1234})` uses Western digits: `/1.?234/` matches and `/[٠-٩]/` does not.
  - An unknown key returns `'nope'`.
- [ ] **Step 2:** `cd mobile && npx jest src/i18n` → FAIL.
- [ ] **Step 3:** Implement `mobile/src/i18n/format.ts` and `polyfills.ts`.
- [ ] **Step 4:** `npx jest src/i18n` → PASS.
- [ ] **Step 5: Commit** `mobile/package.json mobile/package-lock.json mobile/src/i18n mobile/app/_layout.tsx` with the message `feat(mobile): ICU formatMessage with English fallback`.

### Task 3: Move `copy.ts` text into `en.json`; `copy` becomes an adapter

**Files:**
- Create: `mobile/src/__tests__/copy.golden.test.ts`, `mobile/src/__tests__/copy.fixtures.ts`.
- Modify: `shared/strings/en.json` (all of `copy.ts`), `mobile/src/copy.ts` (rewrite), and regenerate.
- Modify: `mobile/src/i18n/store.ts` minimal stub `t(key, params) = formatMessage('en', key, params)`. Task 4 replaces the body and keeps the signature.

**Interfaces:**
- Consumes: `formatMessage` (Task 2).
- Produces: `t(key: MessageKey, params?: Record<string, string | number>): string` in `mobile/src/i18n/store.ts`. `copy` keeps its exact current TypeScript type, so every call site compiles unchanged.

Rules for the conversion:
- Each scalar string becomes a getter: `get search() { return t('search'); }`.
- A function whose body is only interpolation or `n === 1` choices becomes an ICU message (`streakDays`: `{n, plural, one {# day flowing} other {# days flowing}}`). `khatmahRemaining` uses `=0`.
- `unitLabel` and the `Unit`-taking functions use ICU `select` nested with `plural` (`{unit, select, ayahs {{n, plural, one {ayah} other {ayat}}} pages {…} minutes {…} other {…}}`).
- Array parameters (`waitingFor(names)`, `rootMeaning(meaning)`) stay as code. Join with the translated separator key `listSeparator` (`, `) or `rootMeaningSeparator` (` · `), then pass the joined string as one placeholder.
- String arrays (`quranLockDisclosure`, `quranLockParentDisclosure`) become JSON arrays and are read back as a getter returning `string[]`. Nested objects (`quranLockTamper`) stay nested.
- Remove the doc comment that says "never says daily portion"; CONTEXT.md now settles Daily Portion. Leave the wording of every value unchanged in this task.

- [ ] **Step 1: Write the golden test before touching `copy.ts`.** `copy.fixtures.ts` exports `args: Partial<Record<keyof typeof copy, unknown[][]>>` with sample arguments for every function entry. For each `n`-taking entry, cover `0`, `1`, `2` and `12`; for `Unit` entries, cover every unit. `copy.golden.test.ts` builds `{ key: value | fn(...args) }` for every key and calls `expect(out).toMatchSnapshot()`. It also asserts that every function key has fixtures, so a missing fixture fails the test.
- [ ] **Step 2:** `npx jest src/__tests__/copy.golden.test.ts` writes the snapshot from the current `copy.ts`. Commit only the two test files and the snapshot, with the message `test(mobile): freeze current English copy output`.
- [ ] **Step 3:** Write `en.json`, regenerate (`cd shared && npm run gen`) and rewrite `copy.ts` as the adapter.
- [ ] **Step 4:** `npx jest src/__tests__/copy.golden.test.ts src/__tests__/copy.test.ts` → PASS with no snapshot update (never run with `-u`). `npm run typecheck` → 0 errors. Full `npx jest` → PASS.
- [ ] **Step 5: Commit** `shared/strings/en.json mobile/src/copy.ts mobile/src/i18n mobile/src/i18n/generated app/lib/l10n/generated` with the message `refactor(mobile): copy reads from shared ICU strings`.

### Task 4: Interface Language store, per Learner, with device detection

**Files:**
- Modify: `mobile/package.json` (`npx expo install expo-localization`).
- Create: `mobile/src/i18n/language.ts`, `mobile/src/i18n/__tests__/language.test.ts`, `mobile/src/i18n/__tests__/store.test.ts`.
- Modify: `mobile/src/i18n/store.ts`.

**Interfaces:**
- Consumes: `languages`, `LanguageCode` (Task 1); `useLearner` from `mobile/src/state/learner.ts`; `useWelcome` from `mobile/src/state/welcome.ts`.
- Produces:
  - `resolveDeviceLanguage(locales: { languageTag: string }[]): LanguageCode` in `language.ts`. Takes the first tag that matches, in this order: exact code, then script (`zh-HK`/`zh-TW`/`zh-Hant-*` → `zh-Hant`; `zh-*` → `zh-Hans`), then the `pt` region (`pt-BR` → `pt-BR`; any other `pt-*` → `pt-PT`), then the base language. Otherwise `en`. Only visible languages count.
  - `isRtl(code: LanguageCode): boolean`, `visibleLanguages(): Language[]` (`en` plus coverage ≥ `MIN_COVERAGE = 0.9`) and `isBeta(lang: Language): boolean` (`!reviewed`).
  - `useInterfaceLanguage`, a zustand store persisted as `jariya.interfaceLanguage`: `{ account: LanguageCode | null; byLearner: Record<string, LanguageCode>; setLanguage(code: LanguageCode, learnerId: string | null): void }`. Setting with `learnerId === null` sets `account`.
  - `currentLanguage(): LanguageCode`: the active Learner's language, else `account`, else `en` when `useWelcome.getState().done`, else `resolveDeviceLanguage(getLocales())`. Codes no longer visible fall through to the next option.
  - `t(key, params)` = `formatMessage(currentLanguage(), key, params)`.
  - `useLanguageCode(): LanguageCode`, a hook that re-renders when any of the three stores changes.

- [ ] **Step 1: Failing tests:**
  - `language.test.ts`: each Review Focus #1 tag maps as listed. `['xx-YY']` → `'en'`. `['fr-CA','ar']` → `'fr'` (first match wins). `isRtl('ps')` is `true`.
  - `store.test.ts`: (a) with no choice and welcome done, the result is `en` even when the device is `ar` (existing installs stay put). (b) With no choice, welcome not done and device `ha-NG`, the result is `ha`. (c) Account `fr`, Learner A set to `ar` and active Learner B → `fr`; switching to A → `ar` (Review Focus #4). (d) `t('search')` follows `currentLanguage()`.
  - Mock `expo-localization` and the generated catalog so that `ha`, `ar` and `fr` are visible.
- [ ] **Step 2:** `npx jest src/i18n` → FAIL.
- [ ] **Step 3:** Implement the store and language functions.
- [ ] **Step 4:** `npx jest src/i18n` → PASS.
- [ ] **Step 5: Commit** `mobile/package.json mobile/package-lock.json mobile/src/i18n` with the message `feat(mobile): per-Learner Interface Language with device default`.

### Task 5: Layout direction and remount on change

**Files:**
- Modify: `mobile/package.json` (`npx expo install expo-updates`).
- Create: `mobile/src/i18n/direction.ts`, `mobile/src/i18n/__tests__/direction.test.ts`.
- Modify: `mobile/app/_layout.tsx`. The root `<Stack>` gets `key={useLanguageCode()}` so every screen re-reads `copy` when the language changes. Call `applyDirection(currentLanguage())` once before the first render.

**Interfaces:**
- Consumes: `isRtl`, `currentLanguage`, `useLanguageCode` (Task 4).
- Produces: `applyDirection(code: LanguageCode): { needsRestart: boolean }`. It calls `I18nManager.allowRTL(true)` and, when `I18nManager.isRTL !== isRtl(code)`, `I18nManager.forceRTL(isRtl(code))`, returning `needsRestart: true`. Also `restartForDirection(): Promise<void>`, which calls `Updates.reloadAsync()`.

- [ ] **Step 1: Failing tests** (mock `react-native`'s `I18nManager` and `expo-updates`):
  - LTR app + `ar` → `forceRTL(true)` and `needsRestart: true`.
  - RTL app + `ar` → no `forceRTL` and `false`.
  - RTL app + `en` → `forceRTL(false)` and `true`.
  - Declining the restart keeps the store value, and the next `applyDirection(currentLanguage())` at startup returns `false` once `isRTL` matches (Review Focus #5).
- [ ] **Step 2:** `npx jest src/i18n/__tests__/direction.test.ts` → FAIL.
- [ ] **Step 3:** Implement and wire the root layout.
- [ ] **Step 4:** Tests PASS and `npm run typecheck` → 0 errors.
- [ ] **Step 5: Commit** with the message `feat(mobile): RTL direction follows Interface Language`.

### Task 6: Language picker as the first screen and in Settings

**Files:**
- Create: `mobile/app/language.tsx`, `mobile/app/__tests__/language.test.tsx` (follow the test pattern beside existing screen tests).
- Modify: `mobile/app/index.tsx` (redirect), `mobile/app/_layout.tsx` (`<Stack.Screen name="language" options={{ gestureEnabled: false, animation: 'fade' }} />`), `mobile/app/settings.tsx:112` (the row opens `/language?from=settings`; the subtitle is the current language's `nativeName`), `shared/strings/en.json` (new keys below) and regenerate.

**Interfaces:**
- Consumes: `visibleLanguages`, `isBeta`, `useInterfaceLanguage`, `currentLanguage`, `applyDirection`, `restartForDirection`, `useLearner`.
- Produces: route `/language`, with param `from?: 'settings'`.

Behaviour:
- A list of visible languages. Each row shows `nativeName` large and `name` small (English names, so a helper can find a language). Rows show a "Beta" badge when `isBeta`. A search field filters by either name.
- On first open the current language is preselected and pinned to the top. On first install that is the device language.
- "Continue" saves with `setLanguage(code, learnerId)`. From Settings the save applies to the active Learner, or to `account` when there is none. During onboarding it saves to `account`.
- If `applyDirection` reports `needsRestart`, show a confirm with "Restart now" (`restartForDirection()`) and "Later". After that, onboarding goes to `/welcome` and Settings goes back.
- `index.tsx`: when nothing is saved for the account and the welcome isn't done, redirect to `/language`; otherwise keep the current logic. The welcome-done check from Task 4 means existing installs never see it.
- The screen's own text uses `copy`, so it switches language as soon as a row is tapped (preview before Continue).

New `en.json` keys: `languageTitle` "Choose your language", `languageSearch` "Search languages", `languageBeta` "Beta", `languageContinue` "Continue", `languageRestartTitle` "Restart Jariya", `languageRestartBody` "Jariya needs to restart to change the layout direction.", `languageRestartNow` "Restart now", `languageRestartLater` "Later", and `settingsLanguage` "App language" (replaces "System language"). Remove `settingsLanguageValue`.

- [ ] **Step 1: Failing tests:**
  - Rendering `/language` lists English plus the mocked visible languages, with the "Beta" badge on non-reviewed ones.
  - Typing `ara` leaves only Arabic.
  - Tapping Hausa then Continue during onboarding calls `setLanguage('ha', null)` and navigates to `/welcome`.
  - From `from=settings` with active Learner `L1`, Continue calls `setLanguage('ar','L1')` and shows the restart confirm when `applyDirection` returns `needsRestart`.
  - `index.tsx` redirects to `/language` on a fresh install and to `/today` when welcome is done.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. Use the existing `AccessibleText`, `useJariya` tokens and `haptics.tick()` on selection, like `mobile/app/welcome.tsx`.
- [ ] **Step 4:** `npx jest` → PASS, `npm run typecheck` → 0 errors, `npm run lint` → clean.
- [ ] **Step 5: Commit** with the message `feat(mobile): Interface Language picker in onboarding and Settings`.

### Task 7: CI and the first two machine translations

**Files:**
- Create: `.github/workflows/ci-strings.yml`, triggered on `shared/**`, `mobile/**` and `app/lib/l10n/**`. It runs `cd shared && npm ci && npm test && npm run check`, then `cd mobile && npm ci && npm run typecheck && npx jest`.
- Create: `shared/strings/ar.json` and `shared/strings/ha.json` (machine translation, with protected terms from `protected-terms.json`), then fill `protected-terms.json` for `ar` and `ha`.
- Regenerate.

These two prove both directions end to end: Arabic for RTL and Arabic plurals, Hausa as the first priority language. Both stay `reviewed: false` (Beta) until a native speaker signs off. The other ~46 languages are the next plan.

- [ ] **Step 1:** `cd shared && npm run gen` with the new files → validation passes (any errors are fixed in the translation, never by loosening checks). `ar` and `ha` coverage = 1.
- [ ] **Step 2:** `npm run check` → exit 0. `cd mobile && npx jest && npm run typecheck` → PASS.
- [ ] **Step 3: Manual device check** on an iOS simulator and an Android emulator. Fresh install with the device set to Hausa → the picker preselects Hausa → the welcome shows in Hausa. Switch to Arabic in Settings → restart → the tab bar, back chevrons and rows are mirrored, and text renders in the system Arabic font where the custom fonts lack glyphs. Take screenshots of each.
- [ ] **Step 4: Commit** `.github/workflows/ci-strings.yml shared/strings` and generated files, with the message `feat(strings): Arabic and Hausa (beta) + strings CI`.

---

## Out of scope (next plans)

- Machine translation of the other ~46 languages and the native review of the priority six.
- About 380 inline English strings in screens outside `copy.ts` (for example `AUDIENCES` in `mobile/app/welcome.tsx:13`). These need moving into `en.json` plus a lint rule against new inline text.
- Wiring Flutter's `gen-l10n` to the generated ARB files.
- Syncing the Interface Language to the server so it follows the Learner across devices (local only in this plan).
- Suggesting a matching Translation when the Interface Language changes.
