"""Audio -> symbols, exactly as the phone does it (the Swift port in Task 5 mirrors these functions).

  samples (16 kHz mono float32) -> pad -> log_mel -> model -> ctc_greedy -> symbols

Mirrors .scratch/recite-spike/model/inference.py (Hisnlabs/tajweed-v2): Whisper's 80-bin log-mel through
faster-whisper's FeatureExtractor, 0.4 s of silence either side (the training clips have it), CTC best path.
"""
import json
import os

import numpy as np

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
RESOURCES = os.path.join(REPO, 'mobile', 'modules', 'jariya-recite', 'ios', 'Resources')
MODEL_FILE = 'tajweed-v2-int8.onnx'

SAMPLE_RATE = 16000
WINDOW_S = 2.5        # longest window the phone feeds the model
HOP_MS = 250          # the phone runs the model every hop once MIN_WINDOW_S is buffered
MIN_WINDOW_S = 1.0    # shortest window worth decoding
SILENCE_RMS = 0.005   # windows quieter than this are skipped

# The voice gate (battery): the model runs only while there is voice, and until a window ends SETTLE_MS after the
# last voice; other hops repeat the last run's symbols on the new window (what the model would say about silence).
VOICE_FRAME_MS = 20     # loudness is measured per 20 ms frame
VOICE_FLOOR_S = 5.0     # the room's noise floor: the quietest frame of the last 5 s
VOICE_RATIO = 2.5       # a frame at least this far above the floor (and above SILENCE_RMS) is voice
VOICE_WARMUP_S = 1.0    # until this much has been measured, every hop runs the model
SETTLE_MS = 600         # keep running until a window ends this long after the last voice

LEAD = int(SAMPLE_RATE * 0.4)  # zeros padded on each side of a window before the mel
LEAD_MS = 400.0
FRAME_MS = 20.0                # the model's frame: 50 per second
MAX_FRAMES = 3000
BLANK = 0
RIWAYA_HAFS = 0

_extractor = None
_phonemes = None


def _feature_extractor():
    global _extractor
    if _extractor is None:
        from faster_whisper.feature_extractor import FeatureExtractor
        _extractor = FeatureExtractor(feature_size=80)
    return _extractor


def phonemes():
    """The model's 42 symbols (output index 1..42), from the bundled phonemes.json."""
    global _phonemes
    if _phonemes is None:
        with open(os.path.join(RESOURCES, 'phonemes.json'), encoding='utf-8') as f:
            _phonemes = json.load(f)
    return _phonemes


def load_session(path=None):
    """One onnxruntime session for the whole run (loading it is the slow part)."""
    import onnxruntime as ort
    return ort.InferenceSession(path or os.path.join(RESOURCES, MODEL_FILE), providers=['CPUExecutionProvider'])


def pad(x):
    """0.4 s of zeros before and after the window."""
    x = np.asarray(x, np.float32)
    zeros = np.zeros(LEAD, np.float32)
    return np.concatenate([zeros, x, zeros])


def log_mel(x):
    """Whisper 80-bin log-mel of already padded 16 kHz samples -> float32 [80, frames], frames even, <= 3000."""
    mel = _feature_extractor()(np.asarray(x, np.float32), padding=0)
    return np.ascontiguousarray(mel[:, : min(MAX_FRAMES, mel.shape[1] // 2 * 2)], dtype=np.float32)


def ctc_greedy(logprobs, phonemes):
    """CTC best path over logprobs [frames, 1 + len(phonemes)] (index 0 = blank).

    Argmax per frame, repeats collapsed, blanks dropped. Returns [(symbol, p, ms)]: p = exp(logprob) at the first
    frame of the run, ms = (t + 0.5) * 20 - 400 from the start of the unpadded window."""
    ids = logprobs.argmax(-1)
    out, prev = [], BLANK
    for t, i in enumerate(ids):
        if i != prev and i != BLANK:
            out.append((phonemes[i - 1], float(np.exp(logprobs[t, i])), (t + 0.5) * FRAME_MS - LEAD_MS))
        prev = i
    return out


def run_window(session, samples, window_start_ms):
    """One model run on `samples` (a window of 16 kHz float32 audio that starts at `window_start_ms`).

    Returns the event the phone sends to JS:
      {"windowStartMs", "windowEndMs", "emittedMs", "symbols": [{"s", "p", "tMs"}]}
    tMs is on the same clock as windowStartMs (window start + the ctc time). Offline, emittedMs = windowEndMs."""
    samples = np.asarray(samples, np.float32)
    mel = log_mel(pad(samples))
    lp = session.run(None, {'mel': mel[None], 'riwaya': np.array([RIWAYA_HAFS], np.int64)})[0][0]
    end_ms = window_start_ms + len(samples) / (SAMPLE_RATE / 1000)
    return {
        'windowStartMs': window_start_ms,
        'windowEndMs': end_ms,
        'emittedMs': end_ms,
        'symbols': [{'s': s, 'p': p, 'tMs': window_start_ms + ms} for s, p, ms in ctc_greedy(lp, phonemes())],
    }


class VoiceGate:
    """Decides, per hop, whether the model must run (the Swift VoiceGate in ReciteListener.swift mirrors this)."""

    def __init__(self):
        self.frame = VOICE_FRAME_MS * SAMPLE_RATE // 1000
        self.keep = int(VOICE_FLOOR_S * 1000 / VOICE_FRAME_MS)
        self.recent = []          # frame RMS of the last VOICE_FLOOR_S
        self.scanned = 0          # samples measured so far
        self.last_voice_end = None
        self.last_run_end = None

    def scan(self, samples, total):
        """Measure every whole frame in samples[self.scanned:total]."""
        while self.scanned + self.frame <= total:
            x = np.asarray(samples[self.scanned:self.scanned + self.frame], np.float64)
            rms = float(np.sqrt(np.mean(x * x)))
            self.recent.append(rms)
            if len(self.recent) > self.keep:
                self.recent.pop(0)
            self.scanned += self.frame
            if rms >= max(SILENCE_RMS, VOICE_RATIO * min(self.recent)):
                self.last_voice_end = self.scanned

    def should_run(self, end):
        """Whether the window ending at sample `end` needs the model."""
        if self.scanned < VOICE_WARMUP_S * SAMPLE_RATE or self.last_run_end is None:
            return True
        if self.last_voice_end is None:
            return False
        return self.last_voice_end + SETTLE_MS * SAMPLE_RATE // 1000 > self.last_run_end

    def ran(self, end):
        self.last_run_end = end


def carry(last, window_start_ms, window_end_ms):
    """The last run's symbols that are still inside the new window, on the new window (no model run)."""
    return {
        'windowStartMs': window_start_ms,
        'windowEndMs': window_end_ms,
        'emittedMs': window_end_ms,
        'symbols': [x for x in last['symbols'] if x['tMs'] >= window_start_ms],
    }
