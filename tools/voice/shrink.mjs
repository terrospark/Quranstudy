#!/usr/bin/env node
/**
 * Makes the lesson clips small. Run from the repo root after either importer:
 *   node tools/voice/shrink.mjs
 *
 * The importers leave clips at 64 kb/s, which is more than one voice at 24 kHz needs, and every
 * Learner downloads all of them with the app. This rewrites those at 32 kb/s and leaves clips that
 * are already small alone, so running it twice does no harm. Needs ffmpeg with libfdk_aac: the
 * encoder built into ffmpeg is rougher at this size.
 */
import { execFile } from 'node:child_process';
import { readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { paths } from './clips.mjs';

const run = promisify(execFile);
const root = process.env.JARIYA_ROOT ?? fileURLToPath(new URL('../../', import.meta.url));
const { assets } = paths(root);
const clips = readdirSync(assets).filter((f) => f.endsWith('.m4a')).map((f) => join(assets, f));
const total = () => clips.reduce((n, f) => n + statSync(f).size, 0);
const BIG = 40_000; // bits a second

const before = total();
const queue = [...clips];
let made = 0;
async function work() {
  for (let f = queue.shift(); f; f = queue.shift()) {
    const { stdout } = await run('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=bit_rate', '-of', 'csv=p=0', f]);
    if (!(Number(stdout.trim()) > BIG)) continue;
    const small = `${f}.small.m4a`;
    try {
      await run('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-i', f, '-map', '0:a', '-map_metadata', '-1', '-c:a', 'libfdk_aac', '-b:a', '32k', '-flags:a', '+bitexact', '-fflags', '+bitexact', '-movflags', '+faststart', small]);
      if (statSync(small).size < statSync(f).size) { renameSync(small, f); made += 1; }
    } finally {
      rmSync(small, { force: true });
    }
  }
}
await Promise.all(Array.from({ length: Math.max(1, Math.min(3, cpus().length - 1)) }, work));
const mb = (n) => `${(n / 1e6).toFixed(1)} MB`;
console.log(`${made} of ${clips.length} clips made smaller: ${mb(before)} to ${mb(total())}.`);
