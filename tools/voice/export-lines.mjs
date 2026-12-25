#!/usr/bin/env node
/**
 * Collects every Arabic line an Arabic Ladder lesson can speak and writes lines.json for the voice
 * notebook (voice_colab.ipynb). Run from the repo root:  node tools/voice/export-lines.mjs
 *
 * Each line is keyed by a hash of its exact text, so a clip only needs remaking when its text changes.
 * Teaching Arabic only: this module never touches Quran text.
 */
import { register } from 'node:module';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { shareLines } from './readers.mjs';

process.removeAllListeners('warning'); // quiet Node's 'reparsing as ES module' note
register('./hooks.mjs', import.meta.url);
const here = fileURLToPath(new URL('.', import.meta.url));
const grammar = new URL('../../mobile/src/features/grammar/', import.meta.url);
const load = (f) => import(pathToFileURL(fileURLToPath(new URL(f, grammar))).href);

const { CHAPTERS } = await load('chapters.ts');
const { PRACTICE } = await load('practice.ts');
const { splitRuns } = await load('pages.ts');
const { STORY } = await load('story.ts');
const { NOTICE } = await load('content/notice.ts');

export const keyFor = (text) => createHash('sha1').update(text.normalize('NFC')).digest('hex').slice(0, 16);

const lines = new Map();
const wrong = new Set(); // places that show a wrong choice
const add = (text, where) => {
  const t = text.normalize('NFC').trim();
  // Skip non-Arabic text and suffix fragments such as ـكَ, which cannot be spoken alone.
  if (!/[؀-ۿ]/.test(t) || t.includes('ـ')) return;
  const k = keyFor(t);
  if (!lines.has(k)) lines.set(k, { key: k, text: t, where: [] });
  lines.get(k).where.push(where);
};

for (const c of CHAPTERS) {
  c.teach.forEach((p, i) => splitRuns(p).filter((r) => r.ar).forEach((r) => add(r.text, `${c.id}.teach${i}`)));
  c.words.forEach((x, i) => add(x.ar, `${c.id}.word${i}`));
  c.examples.forEach((x, i) => add(x.ar, `${c.id}.example${i}`));
}
for (const [id, story] of Object.entries(STORY)) story.forEach((l, i) => add(l.ar, `${id}.story${i}`));
for (const [id, notice] of Object.entries(NOTICE)) {
  notice.words.forEach((w, i) => add(w.ar, `${id}.notice${i}`));
  for (const said of [notice.shares, ...Object.values(notice.also ?? {})]) {
    for (const r of splitRuns(said)) if (r.ar) add(r.text, `${id}.notice`);
  }
}
for (const drills of Object.values(PRACTICE)) {
  for (const d of drills) {
    // A gap sentence is spoken whole, with the right answer in the gap.
    if (d.ar) add(d.optionsAr ? d.ar.replace(/ـ{2,}/, d.options[d.answer]) : d.ar, d.id);
    if (d.optionsAr) {
      d.options.forEach((o, i) => {
        if (i !== d.answer) wrong.add(`${d.id}.option${i}`);
        add(o, `${d.id}.option${i}`);
      });
    }
  }
}

// A letter the lessons only name ("the ن falls away") carries no vowel, so there is nothing to
// read as written. The voice says its name instead; the clip is still keyed by the text shown.
const LETTER_NAMES = {
  ة: 'تَاءٌ مَرْبُوطَةٌ.',
  ال: 'أَلْ',
  ن: 'نُونٌ.',
  ت: 'تَاءٌ.',
  و: 'وَاوٌ.',
  ي: 'يَاءٌ.',
  س: 'سِينٌ.',
};
const out = [...lines.values()].map((l) => {
  if (/[\u064b-\u0652]/.test(l.text)) return l;
  if (!LETTER_NAMES[l.text]) throw new Error(`${l.text} (${l.where[0]}) has no vowel mark and no name in LETTER_NAMES`);
  return { ...l, say: LETTER_NAMES[l.text] };
});

// Who reads it, and whether it is only ever a wrong choice, so that the reader does not "correct" it.
const before = existsSync(`${here}/lines.json`) ? JSON.parse(readFileSync(`${here}/lines.json`, 'utf8')) : [];
const reader = shareLines(out, Object.fromEntries(before.filter((l) => l.reader).map((l) => [l.key, l.reader])));
for (const l of out) {
  l.reader = reader.get(l.key);
  if (l.where.every((w) => wrong.has(w))) l.wrong = true;
}
writeFileSync(`${here}/lines.json`, JSON.stringify(out, null, 1) + '\n');

// Lines whose clip is not in the app yet. They stay silent there until the notebook is run again
// and import-clips.mjs brings the new zip in; the app's voice test holds this list to account.
const clip = (k) => fileURLToPath(new URL(`../../mobile/assets/voice/${k}.m4a`, import.meta.url));
const awaiting = out.filter((l) => !existsSync(clip(l.key))).map((l) => l.text).sort();
writeFileSync(fileURLToPath(new URL('voiceAwaiting.json', grammar)), JSON.stringify(awaiting, null, 1) + '\n');
console.log(`${awaiting.length} lines await a clip -> mobile/src/features/grammar/voiceAwaiting.json`);
console.log(`${out.length} lines, ${out.reduce((n, l) => n + l.text.length, 0)} characters -> tools/voice/lines.json`);
