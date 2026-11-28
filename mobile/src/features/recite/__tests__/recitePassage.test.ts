import type { AyahProgress, AyahStatus } from '../../../api/hifz';
import { MAX_PASSAGE_AYAT, pickPassage } from '../recitePassage';

const ayah = (verseKey: string, status: AyahStatus): AyahProgress => ({
  verseKey,
  chapter: Number(verseKey.split(':')[0]),
  juz: 1,
  status,
  nextReviewOn: null,
});
const run = (chapter: number, from: number, to: number, status: AyahStatus) =>
  Array.from({ length: to - from + 1 }, (_, i) => ayah(`${chapter}:${from + i}`, status));

it("starts at the first due ayah, ahead of a Learning ayah elsewhere", () => {
  const progress = [ayah('2:1', 'learning'), ...run(67, 3, 5, 'memorized')];
  expect(pickPassage(progress, ['67:3', '2:1'])).toEqual({ chapter: 67, from: 3, to: 5 });
});

it('stops the run at the first ayah marked New', () => {
  const progress = [...run(67, 1, 3, 'memorized'), ayah('67:4', 'new'), ayah('67:5', 'memorized')];
  expect(pickPassage(progress, ['67:1'])).toEqual({ chapter: 67, from: 1, to: 3 });
});

it('stops the run at the first ayah that is not marked at all', () => {
  const progress = [...run(67, 1, 2, 'learning'), ayah('67:4', 'learning')];
  expect(pickPassage(progress, ['67:1'])).toEqual({ chapter: 67, from: 1, to: 2 });
});

it(`never asks for more than ${MAX_PASSAGE_AYAT} ayat`, () => {
  expect(MAX_PASSAGE_AYAT).toBe(10);
  expect(pickPassage(run(2, 1, 40, 'memorized'), ['2:5'])).toEqual({ chapter: 2, from: 5, to: 14 });
});

it('starts at the first Learning ayah when nothing is due', () => {
  const progress = [...run(1, 1, 7, 'memorized'), ...run(78, 2, 4, 'learning')];
  expect(pickPassage(progress, [])).toEqual({ chapter: 78, from: 2, to: 4 });
});

it('takes a due ayah on its own when the list of statuses does not have it', () => {
  expect(pickPassage([], ['36:9'])).toEqual({ chapter: 36, from: 9, to: 9 });
});

it('offers Al-Fatihah when nothing is marked', () => {
  expect(pickPassage([], [])).toEqual({ chapter: 1, from: 1, to: 7 });
  expect(pickPassage([ayah('2:1', 'new')], [])).toEqual({ chapter: 1, from: 1, to: 7 });
});

it('ignores a malformed due key', () => {
  expect(pickPassage(run(78, 1, 2, 'learning'), ['', 'x:y'])).toEqual({ chapter: 78, from: 1, to: 2 });
});
