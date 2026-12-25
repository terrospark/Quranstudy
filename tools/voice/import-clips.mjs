#!/usr/bin/env node
/**
 * Brings AI clips from the voice notebook into the app. Run from the repo root:
 *   node tools/voice/import-clips.mjs path/to/jariya-voice.zip
 *
 * Copies each clip to mobile/assets/voice/<key>.m4a and rewrites voiceClips.ts. A line a person has
 * read keeps that recording. Fails if any line would be left with no clip, so the app never shows a
 * silent speaker, and if two different lines share one recording, so a dropped vowel mark is caught.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { paths, readLines, readReal, twins, writeTable } from './clips.mjs';

const zip = process.argv[2];
if (!zip) throw new Error('Usage: node tools/voice/import-clips.mjs path/to/jariya-voice.zip');
const root = process.env.JARIYA_ROOT ?? fileURLToPath(new URL('../../', import.meta.url));
const { assets } = paths(root);
const tmp = mkdtempSync(join(tmpdir(), 'jariya-voice-'));
try {
  execFileSync('unzip', ['-q', zip, '-d', tmp]);
  const lines = readLines(root);
  const real = readReal(root);
  const fresh = (l) => join(tmp, `${l.key}.m4a`);
  const mine = (l) => join(assets, `${l.key}.m4a`);
  const use = (l) => (!real[l.key] && existsSync(fresh(l)) ? fresh(l) : mine(l));
  const missing = lines.filter((l) => !existsSync(use(l)));
  if (missing.length) throw new Error(`${missing.length} lines have no clip, e.g. ${missing[0].text}`);
  const same = twins(lines, use);
  if (same.length) throw new Error(`${same.length} pairs of different lines have the very same audio, e.g. ${same.slice(0, 5).join(' ; ')}`);
  mkdirSync(assets, { recursive: true });
  for (const l of lines) if (use(l) !== mine(l)) cpSync(fresh(l), mine(l));
  const n = writeTable(root, real);
  console.log(`${n.voiced} clips in the app: ${n.real} read by people, ${n.voiced - n.real} in the AI voice.`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
