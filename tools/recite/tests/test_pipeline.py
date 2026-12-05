"""Pipeline behaviour the phone must reproduce, and the committed fixtures Tasks 4 and 5 read."""
import glob
import json
import os
import zlib

import numpy as np
import pytest

import pipeline as pl

REPO = pl.REPO
PARITY = os.path.join(REPO, 'mobile', 'modules', 'jariya-recite', 'tests', 'parity')
STREAMS = os.path.join(REPO, 'mobile', 'src', 'features', 'recite', 'engine', '__fixtures__')
REFERENCE = os.path.join(pl.RESOURCES, 'reference')
MAX_FIXTURE_BYTES = 300 * 1024
# A symbol's time comes from a frame whose receptive field reaches past the window edge, so near a cut word the model
# places a symbol slightly outside [windowStartMs, windowEndMs]. Over the 11 recorded streams (22.5k symbols): 233 start
# up to 70 ms early, 25 end up to 90 ms late. Anything beyond this slack is a bug in the time formula.
EDGE_SLACK_MS = 100


def stream_files():
    return sorted(glob.glob(os.path.join(STREAMS, '*.json')))


def load_stream(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def passage_word_count(p):
    with open(os.path.join(REFERENCE, f"{p['chapter']:03d}.json.deflate"), 'rb') as f:
        ref = json.loads(zlib.decompress(f.read(), -15).decode('utf-8'))
    return sum(len(ref['ayat'][a - 1]) for a in range(p['from'], p['to'] + 1))


def test_even_frames():
    x = np.zeros(int(1.01 * pl.SAMPLE_RATE), np.float32)
    assert log_mel_frames(x) % 2 == 0
    assert log_mel_frames(pl.pad(x)) % 2 == 0


def log_mel_frames(x):
    return pl.log_mel(x).shape[1]


def test_ctc_times():
    # frames 25 and 60 start two symbol runs; time = (t + 0.5) * 20 - 400 ms
    lp = np.full((100, 4), -10.0, np.float32)
    lp[:, 0] = 0.0
    lp[25:30, 2] = 0.0
    lp[25:30, 0] = -10.0
    lp[60:62, 3] = -0.5
    lp[60:62, 0] = -10.0
    out = pl.ctc_greedy(lp, ['a', 'b', 'c'])
    assert [(s, round(ms, 6)) for s, _, ms in out] == [('b', 110.0), ('c', 810.0)]
    assert out[0][1] == pytest.approx(1.0)
    assert out[1][1] == pytest.approx(np.exp(-0.5), rel=1e-6)


def synthetic_audio(seconds):
    rng = np.random.default_rng(7)
    t = np.arange(int(seconds * pl.SAMPLE_RATE)) / pl.SAMPLE_RATE
    return (0.2 * np.sin(2 * np.pi * 220 * t) + 0.02 * rng.standard_normal(len(t))).astype(np.float32)


def test_stream_event_bounds():
    import make_fixtures as mf
    session = pl.load_session()
    events = mf.simulate_stream(session, synthetic_audio(4.5))
    assert events, 'a loud signal must produce windows'
    for e in events:
        assert e['windowEndMs'] - e['windowStartMs'] <= pl.WINDOW_S * 1000
        assert e['emittedMs'] == e['windowEndMs']
        for sym in e['symbols']:
            assert e['windowStartMs'] - EDGE_SLACK_MS <= sym['tMs'] <= e['windowEndMs'] + EDGE_SLACK_MS


def test_stream_hops_and_silence():
    import make_fixtures as mf
    session = pl.load_session()
    loud = synthetic_audio(2.0)
    quiet = np.zeros(int(2.0 * pl.SAMPLE_RATE), np.float32)
    assert mf.simulate_stream(session, quiet) == []
    events = mf.simulate_stream(session, np.concatenate([loud, quiet]))
    ends = [e['windowEndMs'] for e in events]
    # first window once 1.0 s is buffered, then every hop; the window is the last <= 3.0 s
    assert ends[0] == pl.MIN_WINDOW_S * 1000
    assert all(b - a == pl.HOP_MS for a, b in zip(ends, ends[1:]))
    assert events[-1]['windowEndMs'] > 2000  # windows holding some of the loud part keep coming
    assert all(e['windowStartMs'] == max(0, e['windowEndMs'] - pl.WINDOW_S * 1000) for e in events)


def test_parity_files():
    def read_f32(name):
        raw = open(os.path.join(PARITY, name), 'rb').read()
        frames = int(np.frombuffer(raw[:4], '<u4')[0])
        return frames, np.frombuffer(raw[4:], '<f4')

    x = np.fromfile(os.path.join(PARITY, 'mel_in.f32'), '<f4')
    assert len(x) == int(3.8 * pl.SAMPLE_RATE)
    frames, mel = read_f32('mel_out.f32')
    expected = pl.log_mel(x)
    assert frames == expected.shape[1] and expected.shape[0] == 80
    assert mel.shape == (80 * frames,)
    np.testing.assert_array_equal(mel.reshape(80, frames), expected)

    frames, lp = read_f32('ctc_in.f32')
    lp = lp.reshape(frames, 1 + len(pl.phonemes()))
    out = json.load(open(os.path.join(PARITY, 'ctc_out.json'), encoding='utf-8'))
    assert out['frames'] == frames
    again = pl.ctc_greedy(lp, pl.phonemes())
    assert [(s['s'], s['ms']) for s in out['symbols']] == [(s, ms) for s, _, ms in again]
    assert out['symbols'], 'the real window must decode to something'


def test_stream_fixtures_shape():
    files = stream_files()
    assert {os.path.basename(f)[:-5] for f in files} == {
        'fatiha_alafasy', 'fatiha_husary', 'fatiha_minshawy', 'ikhlas_husary', 'ikhlas_istiadha', 'skip_word',
        'wrong_ayah', 'restart_two_back', 'restart_ayah_start', 'waqf_mid_ayah', 'noise_10db'}
    for path in files:
        assert os.path.getsize(path) < MAX_FIXTURE_BYTES, path
        fx = load_stream(path)
        assert fx['case'] == os.path.basename(path)[:-5]
        n = passage_word_count(fx['passage'])
        ex = fx['expect']
        assert ex['said'] == 'all' or all(0 <= i < n for i in ex['said'])
        for key in ('retry', 'slips'):
            assert all(0 <= i < n for i in ex[key])
        assert fx['events']
        prev_end = 0
        for e in fx['events']:
            assert set(e) == {'windowStartMs', 'windowEndMs', 'emittedMs', 'symbols'}
            assert e['windowEndMs'] > prev_end
            prev_end = e['windowEndMs']
            for sym in e['symbols']:
                assert set(sym) == {'s', 'p', 'tMs'}
                assert e['windowStartMs'] - EDGE_SLACK_MS <= sym['tMs'] <= e['windowEndMs'] + EDGE_SLACK_MS
