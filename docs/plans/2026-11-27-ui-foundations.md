# UI Foundations (fine-tune Stage 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make every screen of the Expo client share one type system, one button system and one card style, so the app stops looking like several designs stitched together.

**Architecture:** The app already funnels almost all text through two seams (`AccessibleText` on React Native, `swiftFont` on SwiftUI), all buttons through `ActionButton` / `SwiftButton`, and all cards through `Card` / `SwiftCard`. This plan changes those seams and the palette, not the 150+ screens that use them. Screen-level layout changes are Stage 3.

**Tech Stack:** Expo SDK 58, React Native 0.88, `@expo/ui/swift-ui` (iOS tab screens), Jest + React Native Testing Library.

**Scope:** `mobile/` only. Flutter client is out of scope (ADR 0005: Expo ships first).

## Decisions this plan implements

| Decision | Source |
|---|---|
| All UI text and headings use the system font (San Francisco / Roboto); Inter, Fraunces and Sora are no longer used | user, 2026-11-27 |
| Crimson Pro serif stays for long reading only (translations, tafsir) | user, 2026-11-27 |
| One filled accent button per screen; other buttons are tinted or plain | user, 2026-11-27 |
| One card style; accent colour only on tappable things; gold for active verse, ayah markers, surah headers | user, 2026-11-27 |
| Paper is the default theme; Night Gold and Noor stay as options | user, 2026-11-27 |

## Out of scope (later stages, separate plans)

- Stage 2: glass only on navigation, scroll edge effect, tab bar minimise only while audio plays.
- Stage 3: Today / Progress / Practice / Surahs / Reader layouts, wording (Daily Portion, one word for ayah), empty states.
- Stage 4: theme colour retune with measured contrast, "hide stats while reading", forgiving streaks.
- Replacing the 428 literal `'Inter-*'` strings in screen styles. They keep working as logical names through the seam (Task 2). A codemod can remove them later.

## Known facts

- `mobile/src/theme/type.ts` holds the `type` tokens and `fontFamilyForAccessibility`.
- `mobile/src/ui/AccessibleText.tsx` is imported by 156 files. Only `LengthSheet.tsx`, `MushafLines.tsx`, `SurahBanner.tsx` import raw `Text`; 19 files use `TextInput`.
- `mobile/src/ui/swift/type.ts` `swiftFont(token, size)` is the only SwiftUI font seam.
- `swiftUIScreens()` is true on iOS, so tab screens there are SwiftUI; Android uses the RN twins. Every task must change both.
- Light Noor has a black `buttonFill` (`#0D1117`) while Paper's is its accent (`#2F5D8C`). That is why buttons are black on some themes and blue on others.
- Crimson Pro has no Hausa hooked letters (ɗ ƙ ɓ ƴ) and no Arabic. The system font has both.
- Baseline before starting: full `npx jest --ci` in `mobile/` = 2221 pass, 2 fail (`src/__tests__/config.test.ts`, `__tests__/app/account.test.tsx`). Those two are not this plan's to fix.

## File structure

| File | Change |
|---|---|
| `mobile/src/theme/type.ts` | Add `resolveFont()`; `display` token becomes a system-font heading; three heading sizes |
| `mobile/src/theme/fonts.ts` | Remove Inter, Fraunces, Sora entries |
| `mobile/src/ui/AccessibleText.tsx` | Resolve logical family to system font + weight |
| `mobile/src/ui/AccessibleTextInput.tsx` (new) | Same resolution for inputs |
| `mobile/src/ui/swift/type.ts` | `swiftFont` emits weight, no family, for UI tokens |
| `mobile/src/ui/primitives/ActionButton.tsx`, `mobile/src/ui/swift/SwiftButton.tsx` | Variants `filled` / `tinted` / `plain` |
| `mobile/src/theme/palettes.ts` | `buttonFill` = accent in every theme; new `tintFill`, `tintInk` tokens |
| `mobile/src/ui/primitives/Card.tsx`, `mobile/src/ui/swift/SwiftCard.tsx` | One shared style, no shadow |
| `mobile/src/theme/__tests__/*.ts`, `mobile/src/ui/**/__tests__/*` | Updated and new tests |

---

### Task 1: `resolveFont` — logical family to real font

**Files:**
- Modify: `mobile/src/theme/type.ts`
- Test: `mobile/src/theme/__tests__/type.test.ts`

**Interface produced:**

```ts
export type FontWeight = '400' | '500' | '600' | '700';
export type ResolvedFont = { fontFamily?: string; fontWeight?: FontWeight };
/** Logical family (a `type` token value) to what the platform should draw. Unknown families pass through. */
export function resolveFont(family: string | undefined, boldText: boolean): ResolvedFont;
export const scale: { title: 28; heading: 20; subheading: 17; body: 17; small: 14; caption: 12 };
```

- [ ] **Step 1: Write the failing tests** (append to `type.test.ts`)

```ts
import { resolveFont } from '../type';

describe('resolveFont', () => {
  it('draws UI families in the system font with a weight', () => {
    expect(resolveFont('Inter-Regular', false)).toEqual({ fontWeight: '400' });
    expect(resolveFont('Inter-Medium', false)).toEqual({ fontWeight: '500' });
    expect(resolveFont('Inter-SemiBold', false)).toEqual({ fontWeight: '600' });
  });
  it('draws old display and Sora headings in the system font, semibold', () => {
    expect(resolveFont('Fraunces-SemiBold', false)).toEqual({ fontWeight: '600' });
    expect(resolveFont('Sora-SemiBold', false)).toEqual({ fontWeight: '600' });
  });
  it('steps each UI weight up one for system Bold Text', () => {
    expect(resolveFont('Inter-Regular', true)).toEqual({ fontWeight: '500' });
    expect(resolveFont('Inter-Medium', true)).toEqual({ fontWeight: '600' });
    expect(resolveFont('Inter-SemiBold', true)).toEqual({ fontWeight: '700' });
  });
  it('keeps the reading serif and the Arabic faces as bundled families', () => {
    expect(resolveFont('CrimsonPro-Regular', false)).toEqual({ fontFamily: 'CrimsonPro-Regular' });
    expect(resolveFont('CrimsonPro-Regular', true)).toEqual({ fontFamily: 'CrimsonPro-SemiBold' });
    expect(resolveFont('AmiriQuran', true)).toEqual({ fontFamily: 'AmiriQuran' });
  });
  it('returns nothing for no family', () => {
    expect(resolveFont(undefined, false)).toEqual({});
  });
});
```

Also replace the three old tests `'every family in type.ts is registered in the font map'`, `'keeps the existing families registered'` and `'has the exact family names and scale'` with:

```ts
it('registers every bundled family a token resolves to', () => {
  for (const family of Object.values(type)) {
    const resolved = resolveFont(family, false).fontFamily;
    if (resolved) expect(Object.keys(fonts)).toContain(resolved);
  }
});
it('has three heading sizes', () => {
  expect(scale).toEqual({ title: 28, heading: 20, subheading: 17, body: 17, small: 14, caption: 12 });
});
```

- [ ] **Step 2: Run, expect failure**

`cd mobile && npx jest --ci src/theme/__tests__/type.test.ts` → FAIL, `resolveFont is not a function`.

- [ ] **Step 3: Implement** (add to `type.ts`; leave the `type` token values unchanged, they are now logical names)

```ts
export type FontWeight = '400' | '500' | '600' | '700';
export type ResolvedFont = { fontFamily?: string; fontWeight?: FontWeight };

/** Logical families drawn by the system font. Fraunces and Sora were heading faces; headings are sans now. */
const systemWeights: Readonly<Record<string, FontWeight>> = Object.freeze({
  'Inter-Regular': '400',
  'Inter-Medium': '500',
  'Inter-SemiBold': '600',
  'Fraunces-SemiBold': '600',
  'Sora-SemiBold': '600',
});
const bolder: Readonly<Record<FontWeight, FontWeight>> = Object.freeze({ '400': '500', '500': '600', '600': '700', '700': '700' });

export function resolveFont(family: string | undefined, boldText: boolean): ResolvedFont {
  if (!family) return {};
  const weight = systemWeights[family];
  if (weight) return { fontWeight: boldText ? bolder[weight] : weight };
  return { fontFamily: fontFamilyForAccessibility(family, boldText) };
}

export const scale = Object.freeze({ title: 28, heading: 20, subheading: 17, body: 17, small: 14, caption: 12 });
```

Remove the `Inter-*` rows from `boldFamilies` (only Crimson Pro rows remain) and delete `boldType`'s Inter rows; keep `typeForAccessibility` exported and returning `type` with the Crimson rows swapped.

- [ ] **Step 4: Run, expect pass**; then `npm run typecheck` and fix any use of `scale.title`/`scale.heading` that depended on 32/22 only if a test pins it.

- [ ] **Step 5: Commit** `feat(mobile): resolveFont maps UI families to the system font`

---

### Task 2: React Native text and inputs use `resolveFont`

**Files:**
- Modify: `mobile/src/ui/AccessibleText.tsx`
- Create: `mobile/src/ui/AccessibleTextInput.tsx`
- Modify: `mobile/src/features/practice/LengthSheet.tsx`, `mobile/src/features/reader/MushafLines.tsx`, `mobile/src/features/reader/SurahBanner.tsx` (only where they style Latin text with an Inter/Fraunces family), and the 19 `TextInput` files
- Test: `mobile/src/ui/__tests__/accessibleText.test.tsx` (new)

- [ ] **Step 1: Failing test**

```tsx
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { AccessibleText } from '../AccessibleText';

const styleOf = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);

it('draws an Inter family as the system font with its weight', async () => {
  await render(<AccessibleText testID="t" style={{ fontFamily: 'Inter-SemiBold', fontSize: 17 }}>Hi</AccessibleText>);
  expect(styleOf('t').fontFamily).toBeUndefined();
  expect(styleOf('t').fontWeight).toBe('600');
});
it('leaves the reading serif alone', async () => {
  await render(<AccessibleText testID="t" style={{ fontFamily: 'CrimsonPro-Regular' }}>Hi</AccessibleText>);
  expect(styleOf('t').fontFamily).toBe('CrimsonPro-Regular');
});
it('keeps an explicit fontWeight the caller set', async () => {
  await render(<AccessibleText testID="t" style={{ fontFamily: 'Inter-Regular', fontWeight: '700' }}>Hi</AccessibleText>);
  expect(styleOf('t').fontWeight).toBe('700');
});
```

- [ ] **Step 2: Run, expect failure** (`fontFamily` is `'Inter-SemiBold'`).

- [ ] **Step 3: Implement**

```tsx
export const AccessibleText = forwardRef<ComponentRef<typeof NativeText>, TextProps>(function AccessibleText({ style, ...props }, ref) {
  const boldText = useBoldText();
  const flat = StyleSheet.flatten(style);
  const resolved = resolveFont(flat?.fontFamily, boldText);
  if (resolved.fontFamily === flat?.fontFamily && !resolved.fontWeight) return <NativeText {...props} ref={ref} style={style} />;
  // undefined fontFamily selects the platform font; a caller's own weight wins over the token's.
  const override = { fontFamily: resolved.fontFamily, fontWeight: flat?.fontWeight ?? resolved.fontWeight };
  return <NativeText {...props} ref={ref} style={[style, override]} />;
});
```

`AccessibleTextInput.tsx` is the same wrapper around `TextInput` (forwardRef, `TextInputProps`). Replace `TextInput` imports in the 19 files with it (`grep -rln "TextInput" src app --include=*.tsx | grep -v __tests__`). In the three raw-`Text` files, switch Latin text to `AccessibleText`; leave Arabic mushaf lines on raw `Text`.

- [ ] **Step 4: Run** `npx jest --ci src/ui src/features/reader src/features/tafsir src/theme`. Tests that assert `fontFamily: 'Inter-…'` or `'Fraunces-SemiBold'` on rendered text now need the weight instead; update them (known files: `tafsirtext.test.tsx`, `reader.test.tsx`, `theme.test.tsx`, `components.test.tsx`).

- [ ] **Step 5: Commit** `feat(mobile): RN text and inputs draw UI families in the system font`

---

### Task 3: SwiftUI text uses the system font

**Files:**
- Modify: `mobile/src/ui/swift/type.ts`
- Test: `mobile/src/ui/swift/__tests__/type.test.ts` (new; check `foundation.test.tsx` for an existing `swiftFont` assertion first and update it rather than duplicate)

- [ ] **Step 1: Failing test**

```ts
import { swiftFont } from '../type';

it('uses the system font with a weight for UI tokens', () => {
  expect(swiftFont('uiSemiBold', 17)).toEqual(expect.objectContaining({ params: expect.objectContaining({ weight: 'semibold', size: 17 }) }));
  expect(JSON.stringify(swiftFont('uiSemiBold', 17))).not.toContain('Inter');
});
it('draws the display token as system semibold', () => {
  expect(JSON.stringify(swiftFont('display', 22))).not.toContain('Fraunces');
});
it('keeps the reading serif family', () => {
  expect(JSON.stringify(swiftFont('reading', 17))).toContain('CrimsonPro-Regular');
});
```

Before writing, print one modifier (`console.log(swiftFont('ui', 17))`) to confirm the object shape (`$type`, `params`) and adjust the matcher to it.

- [ ] **Step 2: Run, expect failure.**

- [ ] **Step 3: Implement**

```ts
const swiftWeight = { '400': 'regular', '500': 'medium', '600': 'semibold', '700': 'bold' } as const;

export function swiftFont(token: SwiftFontToken, size: number) {
  const scaled = size * Math.min(PixelRatio.getFontScale(), MAX_FONT_SCALE);
  const { fontFamily, fontWeight } = resolveFont(fontToken[token], getBoldText());
  return fontFamily ? font({ family: fontFamily, size: scaled }) : font({ size: scaled, weight: swiftWeight[fontWeight ?? '400'] });
}
```

- [ ] **Step 4: Run** `npx jest --ci src/ui/swift src/screens src/features` and update assertions that pinned an Inter/Fraunces `family` param.

- [ ] **Step 5: Commit** `feat(mobile): SwiftUI text draws UI tokens in the system font`

---

### Task 4: Stop bundling Inter, Fraunces and Sora

**Files:**
- Modify: `mobile/src/theme/fonts.ts`, `mobile/src/theme/__tests__/type.test.ts`
- Delete: `mobile/assets/fonts/Inter-*.ttf`, `Fraunces-SemiBold.ttf`, `Sora-SemiBold.ttf`, `OFL-Fraunces.txt` (keep `OFL-CrimsonPro.txt`)
- Modify: `docs/CREDITS.md` (remove the three families)

- [ ] **Step 1: Failing test** (add to `type.test.ts`, and change the OFL test to expect only `OFL-CrimsonPro.txt`)

```ts
it('bundles no UI sans or heading serif; the system font draws those', () => {
  expect(Object.keys(fonts).filter((k) => /^(Inter|Fraunces|Sora)/.test(k))).toEqual([]);
});
```

- [ ] **Step 2: Run, expect failure.**
- [ ] **Step 3:** Remove the five entries from `fonts.ts`; `git rm` the files; check nothing else requires them: `grep -rnE "Inter-|Fraunces|Sora" mobile/app.json mobile/app.config.* mobile/src/theme/fonts.ts` returns nothing. Check for any raw `fontFamily: 'Inter…'` passed to a non-wrapped component: `grep -rnE "<(Text|TextInput|Animated\.Text)\b" mobile/src mobile/app --include=*.tsx | grep -v __tests__` and wrap any Latin-text hit.
- [ ] **Step 4:** `npx jest --ci src/theme` passes; `npm run typecheck` clean.
- [ ] **Step 5: Commit** `chore(mobile): drop Inter, Fraunces and Sora from the bundle`

---

### Task 5: Button colour is the accent in every theme

**Files:**
- Modify: `mobile/src/theme/palettes.ts`
- Test: `mobile/src/theme/__tests__/theme.test.tsx` (or a new `palettes.test.ts` beside it)

New tokens on `Jariya`: `tintFill: string` (accent at 14% over `bg`), `tintInk: string` (the accent, or `ink` if the accent on `tintFill` is under 4.5:1).

- [ ] **Step 1: Failing test**

```ts
import { contrast } from '../contrast';
import { palette, type Family } from '../palettes';

const families: Family[] = ['paper', 'nightGold', 'noor'];
describe.each(families)('%s buttons', (family) => {
  it.each([false, true])('fills with the accent and stays readable (dark=%s)', (dark) => {
    const j = palette(family, dark);
    expect(j.buttonFill).toBe(j.accent);
    expect(contrast(j.buttonInk, j.buttonFill)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(j.tintInk, j.tintFill)).toBeGreaterThanOrEqual(4.5);
  });
});
```

- [ ] **Step 2: Run, expect failure** (Noor light `#0D1117`, Night Gold light `#1B1A17`; `tintFill` undefined).
- [ ] **Step 3: Implement.** Set `buttonFill` to the accent for `noorLight` (`#2F6BD8`, ink `#FFFFFF`) and `goldLight` (`#845A0A`, ink `#FFFFFF`). In `palette()`, after `full` is built, add:

```ts
const tintFill = blend(withAlpha(full.accent, 0.14), full.bg);
const tintInk = contrast(full.accent, tintFill) >= 4.5 ? full.accent : full.ink;
```

and spread `tintFill, tintInk` into both branches of `built`. If any pair still fails the test, darken (light themes) or lighten (dark themes) only `buttonInk`; do not change the accents here (Stage 4 owns accent tuning).

- [ ] **Step 4: Run, expect pass**; run `npx jest --ci src/theme src/ui` for snapshot fallout.
- [ ] **Step 5: Commit** `feat(mobile): buttons fill with the theme accent; add tint tokens`

---

### Task 6: Three button styles — filled, tinted, plain

**Files:**
- Modify: `mobile/src/ui/primitives/ActionButton.tsx`, `mobile/src/ui/swift/SwiftButton.tsx`
- Test: `mobile/src/ui/primitives/__tests__/components.test.tsx`, `mobile/src/ui/swift/__tests__/foundation.test.tsx`

**Interface:** `variant: 'filled' | 'tinted' | 'plain'`. The old names stay accepted so 100 call sites keep compiling: `'outline'` / `'outlined'` are treated as `'tinted'`. `tone` is kept for now (Stage 3 removes teal call sites per screen).

- [ ] **Step 1: Failing tests** (RN)

```tsx
it('tinted button sits on the tint fill with no border', async () => {
  await render(<ActionButton label="Review" variant="tinted" onPress={() => {}} />);
  const s = StyleSheet.flatten(screen.getByRole('button').props.style);
  expect(s.backgroundColor).toBe(palette('paper', false).tintFill);
  expect(s.borderColor).toBe('transparent');
});
it('plain button has no fill and accent text', async () => {
  await render(<ActionButton label="Skip" variant="plain" onPress={() => {}} />);
  expect(StyleSheet.flatten(screen.getByRole('button').props.style).backgroundColor).toBe('transparent');
  expect(StyleSheet.flatten(screen.getByText('Skip').props.style).color).toBe(palette('paper', false).accent);
});
it('old outline name draws as tinted', async () => {
  await render(<ActionButton label="Old" variant="outline" onPress={() => {}} />);
  expect(StyleSheet.flatten(screen.getByRole('button').props.style).backgroundColor).toBe(palette('paper', false).tintFill);
});
```

Match the file's existing render helper/theme wrapper. SwiftUI twin: assert `buttonStyle` param is `'borderedProminent'` (filled), `'bordered'` with `tint(j.accent)` (tinted), `'plain'` or `'borderless'` (plain; check which the `buttonStyle` type allows in `@expo/ui/swift-ui/modifiers`).

- [ ] **Step 2: Run, expect failure.**
- [ ] **Step 3: Implement.** RN: filled → `bg = j.buttonFill`, `ink = j.buttonInk`; tinted → `bg = j.tintFill`, `ink = j.tintInk`, no border; plain → transparent, `ink = j.accent`, `minHeight: 44`; disabled → `bg = j.tintFill` at 50% opacity, `ink = j.muted`, no border (so a disabled button no longer looks like a different kind of button). SwiftUI: tinted → `buttonStyle('bordered')` + `tint(j.accent)` + label `foregroundStyle(j.tintInk)`; plain → borderless with `foregroundStyle(j.accent)`. When `fill === false`, add a `fixedSize` modifier (horizontal) to the label so short labels such as "Stage 1" never break mid-word; confirm the modifier's name and params in `node_modules/@expo/ui/build/swift-ui/modifiers` first.
- [ ] **Step 4: Run** `npx jest --ci src/ui __tests__/app` and fix assertions that pinned outline borders.
- [ ] **Step 5: Commit** `feat(mobile): filled, tinted and plain buttons on both renderers`

---

### Task 7: One card style

**Files:**
- Modify: `mobile/src/ui/primitives/Card.tsx`, `mobile/src/ui/swift/SwiftCard.tsx`
- Create: `mobile/src/theme/shape.ts`
- Test: `mobile/src/ui/primitives/__tests__/components.test.tsx`, `mobile/src/ui/swift/__tests__/foundation.test.tsx`

```ts
// mobile/src/theme/shape.ts
/** Shared shape values so the RN and SwiftUI cards cannot drift. */
export const shape = Object.freeze({ cardRadius: 16, cardPadding: 16, cardPaddingCompact: 12, rowGap: 12, sectionGap: 24 });
```

- [ ] **Step 1: Failing tests:** RN `Card` has `borderRadius: shape.cardRadius`, no `shadowOpacity` and no `elevation` in light mode; `SwiftCard`'s corner radius param equals `shape.cardRadius`.
- [ ] **Step 2: Run, expect failure** (radius 14, shadow present).
- [ ] **Step 3: Implement:** both cards read `shape`; remove `lightShadow` from `Card`; keep the hairline `j.cardBorder`. `SwiftGlassCard` is untouched here (Stage 2 retires it from content).
- [ ] **Step 4: Run** `npx jest --ci src/ui`.
- [ ] **Step 5: Commit** `feat(mobile): one card shape for both renderers`

---

### Task 8: Headings

**Files:**
- Modify: `mobile/src/ui/primitives/EditorialText.tsx`, `mobile/src/ui/swift/SwiftText.tsx`
- Test: their existing tests in `components.test.tsx` / `foundation.test.tsx`

- [ ] **Step 1: Failing tests:** the RN heading renders at `scale.heading` (20) with weight `'600'`; `SwiftEditorialHeading` uses `swiftFont('uiSemiBold', scale.heading)`; `SwiftSectionLabel` is not uppercase and uses `swiftFont('uiMedium', 13)`.
- [ ] **Step 2: Run, expect failure.**
- [ ] **Step 3: Implement** using `scale` from `type.ts`; remove the uppercase transform on section labels on both renderers.
- [ ] **Step 4: Run** `npx jest --ci src/ui`.
- [ ] **Step 5: Commit** `feat(mobile): sans headings at the shared sizes`

---

### Task 9: The reading serif falls back to the system font for text it cannot draw

Decided by the user 2026-11-27: keep Crimson Pro for long reading, but use the system font whenever the text has letters Crimson Pro lacks (Hausa ɗ ƙ ɓ ƴ, Arabic, Cyrillic, and so on). The check is on the text itself, not the language code, so it also covers interface strings shown in the serif.

**Files:**
- Modify: `mobile/src/theme/type.ts`, `mobile/src/ui/AccessibleText.tsx`, `mobile/src/ui/swift/type.ts`
- Modify: SwiftUI call sites that show dynamic text in the serif (`grep -rn "swiftFont('reading" mobile/src`), e.g. `mobile/src/screens/today/cards.tsx:113`
- Test: `mobile/src/theme/__tests__/type.test.ts`, `mobile/src/ui/__tests__/accessibleText.test.tsx`, `mobile/src/ui/swift/__tests__/type.test.ts`

**Interface:**

```ts
/** True when every character of `text` is in Crimson Pro (Latin, Latin Extended-A, Vietnamese, common punctuation). */
export function serifCanDraw(text: string): boolean;
export function resolveFont(family: string | undefined, boldText: boolean, text?: string): ResolvedFont;
export function swiftFont(token: SwiftFontToken, size: number, text?: string);
```

- [ ] **Step 1: Failing tests**

```ts
it('serif draws English and Turkish, not Hausa hooked letters or Arabic', () => {
  expect(serifCanDraw('Guide us to the straight path — “Âmin”')).toBe(true);
  expect(serifCanDraw('Doğru yola ilet')).toBe(true);
  expect(serifCanDraw('Ka shiryar da mu ga hanya madaidaiciya, ɗa ƙ')).toBe(false);
  expect(serifCanDraw('اهدنا الصراط')).toBe(false);
});
it('resolveFont swaps the serif for the system font when the text does not fit', () => {
  expect(resolveFont('CrimsonPro-Regular', false, 'ɗaya')).toEqual({ fontWeight: '400' });
  expect(resolveFont('CrimsonPro-SemiBold', false, 'ɗaya')).toEqual({ fontWeight: '600' });
  expect(resolveFont('CrimsonPro-Regular', false, 'one')).toEqual({ fontFamily: 'CrimsonPro-Regular' });
});
```

RN: `<AccessibleText style={{ fontFamily: 'CrimsonPro-Regular' }}>ɗaya</AccessibleText>` has no `fontFamily` and weight `'400'`. SwiftUI: `swiftFont('reading', 18, 'ɗaya')` has no `CrimsonPro` in its JSON.

- [ ] **Step 2: Run, expect failure.**
- [ ] **Step 3: Implement**

```ts
// Ranges read from the font file with `fc-query --format='%{charset}' CrimsonPro-Regular.ttf`.
const SERIF_GAP = /[^\s\u0020-\u017e\u1ea0-\u1ef9\u2010-\u2026\u2030-\u203a\u2122]/u;
export function serifCanDraw(text: string): boolean {
  return !SERIF_GAP.test(text);
}
```

In `resolveFont`, when `family` starts with `CrimsonPro-` and `text !== undefined && !serifCanDraw(text)`, return the system weight (`'400'` for Regular, `'600'` for SemiBold, stepped up for Bold Text). `AccessibleText` passes the text when `children` is a string or an array of strings/numbers (join them); otherwise it passes nothing. `swiftFont` forwards its third argument. Pass the text at every SwiftUI serif call site whose text is not a fixed English literal.


- [ ] **Step 4: Run** `npx jest --ci src/theme src/ui src/features/tafsir src/screens/today`.
- [ ] **Step 5: Commit** `feat(mobile): reading serif falls back to the system font for letters it lacks`

---

### Task 10: Serif headings in Grammar and Lessons become sans

The serif is for long reading only, but Grammar and Lessons use `CrimsonPro-SemiBold` / `readingBold` for titles, prompts and scores.

**Files (titles, prompts, scores only; body explanations and translations keep the serif):**
- RN: `mobile/src/features/grammar/{GrammarTopicScreen,GrammarSummary,GrammarHome,ItemBody,RuleCard}.tsx`, `mobile/src/features/lessons/QuranLessonScreen.tsx`
- SwiftUI: `mobile/src/features/grammar/swift/{GrammarDrillSwift,GrammarHomeSwift,GrammarTopicSwift,GrammarSummarySwift}.tsx`, `mobile/src/features/lessons/swift/{QuranLessonSwift,LessonsSectionSwift}.tsx`

- [ ] **Step 1: Failing guard test** `mobile/src/theme/__tests__/serifUse.test.ts`: read every non-test `.ts`/`.tsx` under `src` and `app` (same file-walk helper as `src/i18n/__tests__/eagerCopy.test.ts`) and fail on any `CrimsonPro-SemiBold`, `font.readingBold`, `type.readingBold` or `swiftFont('readingBold'` outside `src/theme/` and `src/features/tafsir/` (tafsir uses bold inside running text).
- [ ] **Step 2: Run, expect failure** listing the files above.
- [ ] **Step 3:** Replace each hit with `font.uiSemiBold` / `swiftFont('uiSemiBold', size)` at the same size.
- [ ] **Step 4: Run** the guard, then `npx jest --ci src/features/grammar src/features/lessons`, and update assertions that pinned the serif on a heading.
- [ ] **Step 5: Commit** `feat(mobile): Grammar and Lessons headings are sans`

---

### Task 11: Whole-app check

- [ ] **Step 1:** `cd mobile && npm run typecheck` → clean.
- [ ] **Step 2:** `npx jest --ci` → no failures beyond the two baseline ones (`config.test.ts`, `account.test.tsx`).
- [ ] **Step 3:** `npx eslint src/theme src/ui` → no new issues.
- [ ] **Step 4 (manual, needs the phone):** open the app in Expo Go on port 8082 and check, in Paper light and Night Gold dark: Today, Surahs, Progress, Practice, Settings, the reader, and the language picker in Arabic. Look for: system font everywhere except translations; one filled button per screen in the accent colour; no card shadows; no mid-word wraps on Stage chips; Hausa letters ɗ ƙ rendering evenly in UI text.
- [ ] **Step 5:** Record anything that still looks wrong as input to the Stage 2 and Stage 3 plans.
