#!/usr/bin/env node
/**
 * Brings real people's recordings into the app (ADR 0031). Run from the repo root:
 *   node tools/voice/import-readers.mjs path/to/jariya-voice-woman-120-lines.zip [more.zip ...]
 *
 * The zips come from the recording page (build-recorder.mjs). A person's recording replaces the AI
 * clip of the same line, and an AI clip never replaces a person's. Any part of the work can be
 * brought in: what is not recorded yet keeps the voice it has. Keep the zips: they hold the
 * original recordings and each reader's written permission, and neither goes into the repo.
 */
import { execFile, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { paths, readLines, readReal, twins, writeTable } from './clips.mjs';

const run = promisify(execFile);
const zips = process.argv.slice(2);
if (!zips.length) throw new Error('Usage: node tools/voice/import-readers.mjs recordings.zip [more.zip ...]');
const root = process.env.JARIYA_ROOT ?? fileURLToPath(new URL('../../', import.meta.url));
const { assets } = paths(root);
const lines = new Map(readLines(root).map((l) => [l.key, l]));
const real = readReal(root);

// Quiet at both ends cut off, the tap on the button with it, then one loudness for every reader.
const quiet = 'silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.06';
const CLEAN = `highpass=f=70,${quiet},areverse,atrim=start=0.06,asetpts=PTS-STARTPTS,${quiet},areverse`;
async function clean(from, to) {
  const wav = `${to}.wav`;
  await run('ffmpeg', ['-v', 'error', '-y', '-i', from, '-ac', '1', '-ar', '24000', '-af', CLEAN, wav]);
  const { stderr } = await run('ffmpeg', ['-hide_banner', '-nostats', '-i', wav, '-af', 'volumedetect', '-f', 'null', '-']);
  // ffmpeg prints a first, empty report before the real one: the last value counts.
  const last = (name) => Number([...stderr.matchAll(new RegExp(`${name}: (-?[\\d.]+)`, 'g'))].at(-1)?.[1]);
  const [mean, max, samples] = [last('mean_volume'), last('max_volume'), last('n_samples')];
  if (!(samples > 24000 * 0.15) || !Number.isFinite(mean)) return false;
  const gain = Math.min(-22 - mean, -1.5 - max); // as loud as the clips already in the app, never clipped
  await run('ffmpeg', ['-v', 'error', '-y', '-i', wav, '-af', `volume=${gain.toFixed(2)}dB,apad=pad_dur=0.15`, '-c:a', 'aac', '-b:a', '64k', to]);
  rmSync(wav);
  return true;
}

mkdirSync(assets, { recursive: true });
for (const zip of zips) {
  const tmp = mkdtempSync(join(tmpdir(), 'jariya-readers-'));
  try {
    execFileSync('unzip', ['-q', zip, '-d', tmp]);
    const m = JSON.parse(readFileSync(join(tmp, 'manifest.json'), 'utf8'));
    if (m.kind !== 'jariya-readers' || !['m', 'w'].includes(m.reader)) throw new Error(`${zip} is not from the recording page`);
    if (!m.person?.agreed) throw new Error(`${zip} has no permission from the reader`);
    const known = [], old = [], empty = [];
    for (const [key, c] of Object.entries(m.clips)) {
      const l = lines.get(key);
      if (l && l.text === c.text && basename(c.file) === c.file) known.push({ ...l, from: join(tmp, c.file), to: join(tmp, `${key}.done.m4a`) });
      else old.push(c.text);
    }
    const queue = [...known];
    await Promise.all(Array.from({ length: Math.max(1, Math.min(3, cpus().length - 1)) }, async () => {
      for (let l = queue.shift(); l; l = queue.shift()) if (!(await clean(l.from, l.to))) empty.push(l);
    }));
    const good = known.filter((l) => !empty.includes(l));
    const same = twins(good, (l) => l.from);
    if (same.length) throw new Error(`Different lines have the very same recording, e.g. ${same.slice(0, 3).join(' ; ')}`);
    for (const l of good) {
      execFileSync('cp', [l.to, join(assets, `${l.key}.m4a.new`)]);
      renameSync(join(assets, `${l.key}.m4a.new`), join(assets, `${l.key}.m4a`));
      real[l.key] = m.reader;
    }
    console.log(`${basename(zip)}: ${good.length} lines read by a ${m.reader === 'm' ? 'man' : 'woman'}, who agreed on ${m.person.date.slice(0, 10)}`);
    if (old.length) console.log(`  ${old.length} are for lines that have changed since, left out, e.g. ${old[0]}`);
    if (empty.length) console.log(`  ${empty.length} have no voice in them, record again: ${empty.map((l) => l.text).join(' ; ')}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
const n = writeTable(root, real);
console.log(`${n.voiced} clips in the app: ${n.real} read by people, ${n.voiced - n.real} in the AI voice. ${n.silent} lines are still silent.`);
