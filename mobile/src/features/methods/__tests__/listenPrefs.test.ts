import { DEFAULT_PREFS } from '../../../state/playback';
import type { MethodStep } from '../methods';
import { listenBounds, listenPrefs } from '../listenPrefs';

const step = (keys: string[], repeats: number): MethodStep => ({
  kind: 'listen',
  verseKeys: keys,
  repeats,
  look: true,
  stage: 'test',
});

it('one ayah ×3 sets repeatAyah 3', () => {
  expect(listenPrefs(step(['2:5'], 3), DEFAULT_PREFS)).toMatchObject({ repeatAyah: 3, repeatRange: 1, autoAdvance: false });
});

it('pair ×3 sets repeatRange 3', () => {
  expect(listenPrefs(step(['1:1', '1:2'], 3), DEFAULT_PREFS)).toMatchObject({ repeatAyah: 1, repeatRange: 3, autoAdvance: false });
});

it('repeats 4 rounds down to 3', () => {
  expect(listenPrefs(step(['2:5'], 4), DEFAULT_PREFS).repeatAyah).toBe(3);
  expect(listenPrefs(step(['1:1', '1:2'], 4), DEFAULT_PREFS).repeatRange).toBe(3);
});

it('rounds a single ayah of 6 down to 5 and keeps rate and translation audio from the base', () => {
  const base = { ...DEFAULT_PREFS, rate: 1.5, translationAudio: true, autoAdvance: true };
  expect(listenPrefs(step(['2:5'], 6), base)).toEqual({ ...base, repeatAyah: 5, repeatRange: 1, autoAdvance: false });
});

it('counts less than one as one', () => {
  expect(listenPrefs(step(['2:5'], 0), DEFAULT_PREFS).repeatAyah).toBe(1);
});

it('bounds cover first to last key', () => {
  expect(listenBounds(step(['2:5'], 3))).toEqual({ first: 4, last: 4 });
  expect(listenBounds(step(['3:4', '3:5', '3:6'], 1))).toEqual({ first: 3, last: 5 });
});
