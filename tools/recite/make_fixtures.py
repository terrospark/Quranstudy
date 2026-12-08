"""Parity files for the Swift port and symbol-stream fixtures for the TypeScript tracker.

  python tools/recite/make_fixtures.py                 write everything (needs the recitation audio, see below)
  python tools/recite/make_fixtures.py --only skip_word
  python tools/recite/make_fixtures.py --words 1:2 [Alafasy_128kbps]
                                                       print when each word of an ayah is heard (to pick cut points)

Cases live in fixtures.json. Audio is downloaded from everyayah.com into .scratch/recite-tools/audio/<reciter>/
and is never committed; only the symbols the model decodes from it are.
"""
import argparse
import json
import os
import subprocess
import sys
import time
import zlib

import numpy as np

import pipeline as pl

HERE = os.path.dirname(os.path.abspath(__file__))
MANIFEST = os.path.join(HERE, 'fixtures.json')
AUDIO_DIR = os.path.join(pl.REPO, '.scratch', 'recite-tools', 'audio')
AUDIO_URL = 'https://everyayah.com/data/{reciter}/{stem}.mp3'
PARITY_DIR = os.path.join(pl.REPO, 'mobile', 'modules', 'jariya-recite', 'tests', 'parity')
STREAM_DIR = os.path.join(pl.REPO, 'mobile', 'src', 'features', 'recite', 'engine', '__fixtures__')
REFERENCE_DIR = os.path.join(pl.RESOURCES, 'reference')

STABLE_LAG_MS = 300           # Task 4's constants.ts value; only used for the evidence printed here
MAX_FIXTURE_BYTES = 300 * 1024
PARITY_SECONDS = 3.8          # a 3.0 s window plus 0.4 s of padding either side


# ---- the phone, simulated ----------------------------------------------------------------------------------------

def simulate_stream(session, samples, stats=None):
    """Feed `samples` in HOP_MS hops. Once MIN_WINDOW_S is buffered, take the last <= WINDOW_S seconds; skip it if its
    RMS is below SILENCE_RMS (the phone sends nothing), run the model if the voice gate says so, else carry the last
    run's symbols onto it (as the phone does)."""
    samples = np.asarray(samples, np.float32)
    per_ms = pl.SAMPLE_RATE // 1000
    hop = pl.HOP_MS * per_ms
    gate = pl.VoiceGate()
    events = []
    last = None
    runs = hops = 0
    for end in range(hop, len(samples) + 1, hop):
        gate.scan(samples, end)
        if end < pl.MIN_WINDOW_S * pl.SAMPLE_RATE:
            continue
        start = max(0, end - int(pl.WINDOW_S * pl.SAMPLE_RATE))
        window = samples[start:end]
        if float(np.sqrt(np.mean(window.astype(np.float64) ** 2))) < pl.SILENCE_RMS:
            continue
        hops += 1
        if last is None or gate.should_run(end):
            last = pl.run_window(session, window, start // per_ms)
            gate.ran(end)
            runs += 1
            events.append(last)
        else:
            events.append(pl.carry(last, start // per_ms, end // per_ms))
    if stats is not None:
        stats.append((runs, hops))
    return events


# ---- audio -------------------------------------------------------------------------------------------------------

def fetch_audio(reciter, stem):
    path = os.path.join(AUDIO_DIR, reciter, stem + '.mp3')
    if os.path.exists(path):
        return path
    import requests
    os.makedirs(os.path.dirname(path), exist_ok=True)
    for attempt in range(6):
        r = requests.get(AUDIO_URL.format(reciter=reciter, stem=stem), timeout=60)
        if r.status_code == 200:
            with open(path, 'wb') as f:
                f.write(r.content)
            return path
        if r.status_code != 429:
            r.raise_for_status()
        time.sleep(2 ** attempt)
    raise RuntimeError(f'everyayah kept answering 429 for {reciter}/{stem}')


def decode_mp3(path):
    """mp3 -> 16 kHz mono float32 (ffmpeg)."""
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(pl.SAMPLE_RATE), '-f', 'f32le', '-'],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, '<f4').astype(np.float32)


def expand_segments(segments):
    """{"reciter", "ayat": "1:1-7"} -> one segment per ayah; every other segment passes through."""
    out = []
    for seg in segments:
        if 'ayat' not in seg:
            out.append(seg)
            continue
        ref, rng = seg['ayat'].split(':')
        first, _, last = rng.partition('-')
        for a in range(int(first), int(last or first) + 1):
            out.append({k: v for k, v in seg.items() if k != 'ayat'} | {'audio': f'{int(ref):03d}{a:03d}'})
    return out


def build_audio(case, defaults):
    """The recording for a case: lead silence, segments (cut, joined by gaps), tail silence, optional noise.
    Returns (samples, speech_rms)."""
    rate = pl.SAMPLE_RATE
    default_gap = case.get('gap_s', defaults['gap_s'])
    parts = []
    for seg in expand_segments(case['segments']):
        x = decode_mp3(fetch_audio(seg['reciter'], seg['audio']))
        a, b = seg.get('cut', [0, None])
        x = x[int(a * rate): None if b is None else int(b * rate)]
        if parts:  # silence before this segment: its own gap_s, else the case's
            parts.append(np.zeros(int(seg.get('gap_s', default_gap) * rate), np.float32))
        parts.append(x)
    speech = np.concatenate(parts)
    rms = float(np.sqrt(np.mean(speech.astype(np.float64) ** 2)))
    lead = np.zeros(int(case.get('lead_s', defaults['lead_s']) * rate), np.float32)
    tail = np.zeros(int(case.get('tail_s', defaults['tail_s']) * rate), np.float32)
    x = np.concatenate([lead, speech, tail])
    if 'noise_snr_db' in case:
        rng = np.random.default_rng(case.get('seed', 1))
        x = x + (rng.standard_normal(len(x)) * rms / 10 ** (case['noise_snr_db'] / 20)).astype(np.float32)
    return x.astype(np.float32), rms


# ---- reference words and alignment evidence ----------------------------------------------------------------------

def reference(chapter):
    with open(os.path.join(REFERENCE_DIR, f'{chapter:03d}.json.deflate'), 'rb') as f:
        return json.loads(zlib.decompress(f.read(), -15).decode('utf-8'))


def passage_words(passage):
    """Flat [mid, stop, start, joined] forms of every word of the passage, one per API word."""
    ref = reference(passage['chapter'])
    return [w for a in range(passage['from'], passage['to'] + 1) for w in ref['ayat'][a - 1]]


def opener_forms():
    return reference(0)['openers']


def align(words, hyp):
    """Align heard symbols `hyp` [(symbol, ms)] to the concatenated `mid` forms of `words` (Levenshtein opcodes).
    Returns per word {"heard", "start", "end", "ratio"}: the symbols assigned to it, the ms of its first/last one
    (None if none) and how well it matches a form (see ratio below)."""
    import Levenshtein
    mids = [w[0] for w in words]
    owner = [i for i, m in enumerate(mids) for _ in m]
    assigned = [[] for _ in mids]
    heard = ''.join(s for s, _ in hyp)
    for tag, i1, i2, j1, j2 in Levenshtein.opcodes(''.join(mids), heard):
        if tag == 'insert':
            assigned[owner[i1 - 1] if i1 > 0 else 0] += range(j1, j2)
        elif tag != 'delete':  # equal / replace: pair in order, the surplus joins the last ref symbol
            for k in range(j2 - j1):
                assigned[owner[min(i1 + k, i2 - 1)]].append(j1 + k)
    stats = []
    for word, js in zip(words, assigned):
        forms = [f for f in word if f]
        rest = heard[js[0]:] if js else ''
        # Task 4's match rule at the word's heard start: some form f, a prefix of length |f|-2 .. |f|+2
        ratio = min([Levenshtein.distance(rest[:n], f) / len(f) for f in forms for n in range(max(1, len(f) - 2), len(f) + 3)] or [1.0])
        stats.append({
            'heard': ''.join(hyp[j][0] for j in js),
            'start': hyp[js[0]][1] if js else None,
            'end': hyp[js[-1]][1] if js else None,
            'ratio': ratio,
        })
    return stats


def stable_symbols(events):
    """Tracker step 1: from each event keep the symbols in (committedTo, windowEnd - STABLE_LAG_MS]."""
    committed, out = -1e18, []
    for e in events:
        bound = e['windowEndMs'] - STABLE_LAG_MS
        out += [(s['s'], s['tMs']) for s in e['symbols'] if committed < s['tMs'] <= bound]
        committed = max(committed, bound)
    return out


def print_word_times(ref_words, hyp, label):
    """One line per word: best form distance ratio (Task 4 starts MATCH_MAX_RATIO at 0.25) and when it was heard."""
    print(f'-- {label}: heard {"".join(s for s, _ in hyp)}')
    for i, st in enumerate(align(ref_words, hyp)):
        t = '(not heard)' if st['start'] is None else f"{st['start'] / 1000:6.2f}s .. {st['end'] / 1000:6.2f}s"
        flag = '' if st['ratio'] <= 0.25 else '  <-- over 0.25'
        print(f"  word {i:3d} {ref_words[i][0]:>14}  ratio {st['ratio']:.2f}  {t}{flag}")


def case_evidence(case, events):
    words = passage_words(case['passage'])
    if 'spoken' in case:  # the order the words were actually said in (restarts, skips)
        words = [words[i] for i in case['spoken']]
    hyp = stable_symbols(events)
    pre = case.get('preamble')
    if pre:
        words = [[opener_forms()[o][0]] for o in pre] + words
    print_word_times(words, hyp, case['case'])


# ---- output ------------------------------------------------------------------------------------------------------

def compact(value):
    """Floats that are whole numbers become ints; p keeps 3 decimals."""
    if isinstance(value, float) and value == int(value):
        return int(value)
    return value


def event_json(e):
    return json.dumps({
        'windowStartMs': compact(e['windowStartMs']),
        'windowEndMs': compact(e['windowEndMs']),
        'emittedMs': compact(e['emittedMs']),
        'symbols': [{'s': s['s'], 'p': round(s['p'], 3), 'tMs': compact(s['tMs'])} for s in e['symbols']],
    }, ensure_ascii=False, separators=(',', ':'))


def write_stream(case, events):
    os.makedirs(STREAM_DIR, exist_ok=True)
    path = os.path.join(STREAM_DIR, case['case'] + '.json')
    head = json.dumps({'case': case['case'], 'passage': case['passage']}, ensure_ascii=False, separators=(',', ':'))[:-1]
    expect = json.dumps(case['expect'], separators=(',', ':'))
    body = ',\n'.join(event_json(e) for e in events)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(f'{head},"events":[\n{body}\n],"expect":{expect}}}\n')
    size = os.path.getsize(path)
    if size >= MAX_FIXTURE_BYTES:
        raise SystemExit(f"{case['case']}: fixture is {size} bytes, over {MAX_FIXTURE_BYTES}")
    return size


def with_header(frames, arr):
    """4-byte little-endian uint32 frame count, then the float32 little-endian values."""
    return np.array([frames], '<u4').tobytes() + np.ascontiguousarray(arr, '<f4').tobytes()


def write_parity(session, parity):
    """mel_in.f32 (headerless), mel_out.f32 (header + [80][frames]), ctc_in.f32 (header + [frames][43]), ctc_out.json."""
    os.makedirs(PARITY_DIR, exist_ok=True)
    rng = np.random.default_rng(20261206)
    t = np.arange(int(PARITY_SECONDS * pl.SAMPLE_RATE)) / pl.SAMPLE_RATE
    x = 0.25 * np.sin(2 * np.pi * 220 * t) + 0.15 * np.sin(2 * np.pi * 1330 * t + 0.7)
    x += 0.10 * np.sin(2 * np.pi * 3100 * t + 2.1) + 0.03 * rng.standard_normal(len(t))
    x = x.astype('<f4')
    mel = pl.log_mel(x)
    with open(os.path.join(PARITY_DIR, 'mel_in.f32'), 'wb') as f:
        f.write(x.tobytes())
    with open(os.path.join(PARITY_DIR, 'mel_out.f32'), 'wb') as f:
        f.write(with_header(mel.shape[1], mel))

    cfg = parity['ctc_window']
    audio = decode_mp3(fetch_audio(cfg['reciter'], cfg['audio']))
    a, b = cfg['cut']
    window = audio[int(a * pl.SAMPLE_RATE): int(b * pl.SAMPLE_RATE)]
    padded_mel = pl.log_mel(pl.pad(window))
    lp = session.run(None, {'mel': padded_mel[None], 'riwaya': np.array([pl.RIWAYA_HAFS], np.int64)})[0][0]
    with open(os.path.join(PARITY_DIR, 'ctc_in.f32'), 'wb') as f:
        f.write(with_header(lp.shape[0], lp))
    symbols = [{'s': s, 'p': p, 'ms': ms} for s, p, ms in pl.ctc_greedy(lp, pl.phonemes())]
    with open(os.path.join(PARITY_DIR, 'ctc_out.json'), 'w', encoding='utf-8') as f:
        json.dump({'frames': int(lp.shape[0]), 'symbols': symbols}, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(f'parity: mel {mel.shape}, ctc {lp.shape} -> {len(symbols)} symbols')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--only', help='one case name (the parity files are written only without --only)')
    ap.add_argument('--words', metavar='S:A', help='print the time of every word of one ayah and exit')
    ap.add_argument('reciter', nargs='?', default='Alafasy_128kbps', help='reciter for --words')
    args = ap.parse_args()
    session = pl.load_session()

    if args.words:
        s, a = map(int, args.words.split(':'))
        x = decode_mp3(fetch_audio(args.reciter, f'{s:03d}{a:03d}'))
        ev = pl.run_window(session, x, 0)
        print(f'{args.words} {args.reciter}: {len(x) / pl.SAMPLE_RATE:.2f} s')
        print_word_times(passage_words({'chapter': s, 'from': a, 'to': a}), [(q['s'], q['tMs']) for q in ev['symbols']], args.words)
        return

    with open(MANIFEST, encoding='utf-8') as f:
        manifest = json.load(f)
    cases = [c for c in manifest['cases'] if not args.only or c['case'] == args.only]
    if args.only and not cases:
        sys.exit(f'no case {args.only}')
    if not args.only:
        write_parity(session, manifest['parity'])
    for case in cases:
        audio, _ = build_audio(case, manifest['defaults'])
        stats = []
        events = simulate_stream(session, audio, stats)
        size = write_stream(case, events)
        runs, hops = stats[0]
        print(f"{case['case']}: {len(audio) / pl.SAMPLE_RATE:.1f} s audio, {len(events)} events "
              f"(model ran on {runs}, {100 * runs / max(1, hops):.0f}%), {size / 1024:.0f} KB")
        case_evidence(case, events)


if __name__ == '__main__':
    main()
