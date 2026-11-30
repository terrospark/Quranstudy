"""Ayah timings for a whole-surah recording, found by locating per-ayah clips of the same recording
inside it (normalised cross-correlation).

  locate.py <surah_mp3_dir> <ayah_mp3_dir> <out.json> [chapters...]

surah files: NNN.mp3; ayah files: SSSAAA.mp3. Output: {"<chapter>": {"ayat": [[from_ms, to_ms], ...],
"peaks": [...]}}; an existing out.json is extended, so a run can be resumed.
"""
import json
import os
import subprocess
import sys

import numpy as np

SR = 4000
TEMPLATE_S = 6.0
COUNTS = [7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135, 112, 78, 118, 64, 77,
          227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85, 54, 53, 89, 59, 37, 35, 38, 29, 18, 45, 60, 49, 62, 55,
          78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30, 52, 52, 44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42, 29, 19, 36,
          25, 22, 17, 19, 26, 30, 20, 15, 21, 11, 8, 8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6]


def load(path):
    raw = subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


def ncc(window, template):
    """Normalised cross-correlation of template at every offset in window."""
    n, m = len(window), len(template)
    if n < m:
        return np.zeros(1)
    t = template - template.mean()
    tn = np.sqrt((t * t).sum()) or 1.0
    size = 1 << (n + m - 1).bit_length()
    corr = np.fft.irfft(np.fft.rfft(window, size) * np.conj(np.fft.rfft(t, size)), size)[: n - m + 1]
    c1 = np.concatenate([[0.0], np.cumsum(window)])
    c2 = np.concatenate([[0.0], np.cumsum(window * window)])
    s1 = c1[m:] - c1[:-m]
    s2 = c2[m:] - c2[:-m]
    wn = np.sqrt(np.maximum(s2 - s1 * s1 / m, 1e-12))
    return corr / (wn * tn)


def trim(clip):
    """The clip without leading silence, and how many samples were dropped."""
    level = np.abs(clip)
    thr = max(level.max() * 0.05, 1e-4)
    idx = np.nonzero(level > thr)[0]
    lead = int(idx[0]) if len(idx) else 0
    return clip[lead:], lead


def locate(surah, clips):
    out, peaks = [], []
    cursor = 0
    for k, clip in enumerate(clips):
        body, lead = trim(clip)
        template = body[: int(TEMPLATE_S * SR)]
        if len(template) < SR // 4:
            template = clip
            lead = 0
        best = None
        # Near where the last ayah ended first; the whole rest of the surah if that looks wrong.
        for span in ((90 if k == 0 else 25), None):
            lo = max(0, cursor - 2 * SR)
            hi = len(surah) if span is None else min(len(surah), cursor + span * SR + len(template))
            scores = ncc(surah[lo:hi], template)
            i = int(scores.argmax())
            best = (float(scores[i]), lo + i - lead)
            if best[0] >= 0.6:
                break
        peak, start = best
        start = max(0, start)
        out.append([start, start + len(clip)])
        peaks.append(round(peak, 3))
        cursor = start + len(clip)
    ayat = []
    for k, (s, e) in enumerate(out):
        end = out[k + 1][0] if k + 1 < len(out) else min(e, len(surah))
        ayat.append([round(s * 1000 / SR), round(max(end, s + 1) * 1000 / SR)])
    return ayat, peaks


def main():
    surah_dir, ayah_dir, out_path = sys.argv[1:4]
    chapters = [int(c) for c in sys.argv[4:]] or list(range(1, 115))
    result = json.load(open(out_path)) if os.path.exists(out_path) else {}
    for c in chapters:
        if str(c) in result:
            continue
        surah = load(f'{surah_dir}/{c:03d}.mp3')
        clips = [load(f'{ayah_dir}/{c:03d}{a:03d}.mp3') for a in range(1, COUNTS[c - 1] + 1)]
        ayat, peaks = locate(surah, clips)
        order_ok = all(a[0] < b[0] for a, b in zip(ayat, ayat[1:]))
        result[str(c)] = {'ayat': ayat, 'peaks': peaks}
        json.dump(result, open(out_path, 'w'))
        print(c, f'n={len(ayat)} min_peak={min(peaks):.2f} low={sum(p < 0.6 for p in peaks)} ordered={order_ok} '
                 f'first={ayat[0][0]} end={ayat[-1][1]} surah={round(len(surah) * 1000 / SR)}', flush=True)


if __name__ == '__main__':
    main()
