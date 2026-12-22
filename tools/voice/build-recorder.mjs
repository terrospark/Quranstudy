#!/usr/bin/env node
/**
 * Makes the page the two readers record on (ADR 0031), one file that needs nothing else.
 *   node tools/voice/build-recorder.mjs [out.html]
 * The microphone works when the page is opened from https, from localhost, or as a file on a computer.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { register } from 'node:module';
import { fileURLToPath } from 'node:url';

process.removeAllListeners('warning');
register('./hooks.mjs', import.meta.url);
const here = new URL('.', import.meta.url);
const read = (f, as = 'utf8') => readFileSync(fileURLToPath(new URL(f, here)), as);
const { ROUTE } = await import(new URL('../../mobile/src/features/grammar/route.ts', here).href);

const order = new Map(ROUTE.map((w, i) => [w.id, i]));
const levels = [...new Set(ROUTE.map((w) => w.level))];
const lessonOf = (where) => where.slice(0, where.indexOf('.'));
// A line is read once, in the first lesson that shows it.
const lines = JSON.parse(read('lines.json')).map((l) => {
  const lesson = l.where.map(lessonOf).sort((a, b) => order.get(a) - order.get(b))[0];
  if (!order.has(lesson)) throw new Error(`${l.text} is in ${lesson}, which is not in the Route`);
  return { key: l.key, text: l.text, reader: l.reader, lesson, ...(l.say && { say: l.say }), ...(l.wrong && { wrong: true }) };
});
const lessons = ROUTE.map((w) => ({ id: w.id, level: levels.indexOf(w.level), title: `${w.lesson}${w.part ?? ''}. ${w.point}` }));
const html = read('recorder.html')
  .replace('__FONT__', () => read('../../mobile/assets/fonts/ScheherazadeNew-Regular.ttf', 'base64'))
  .replace('__DATA__', () => JSON.stringify({ lessons, lines }).replace(/</g, '\\u003c'));
const out = process.argv[2] ?? 'jariya-voice-recording.html';
writeFileSync(out, html);
console.log(`${lines.length} lines in ${lessons.length} lessons -> ${out} (${Math.round(html.length / 1024)} KB)`);
