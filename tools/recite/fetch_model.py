"""Download the pinned tajweed-v2 ONNX model and write the files the phone bundles.

  python tools/recite/fetch_model.py

Writes into mobile/modules/jariya-recite/ios/Resources/:
  tajweed-v2-int8.onnx   the model (sha256 checked)
  phonemes.json          the model's 42 output symbols (index 1..42; 0 is the CTC blank)
  mel_filters.f32        faster-whisper's 80-bin mel filter bank, float32 little-endian, row-major [80][201]
  manifest.json          what was bundled
"""
import hashlib
import json
import os
import sys

import numpy as np
import requests

import pipeline

REPO_ID = 'Hisnlabs/tajweed-v2'
REVISION = 'b3b0503d32b4d9a8a0447880b4564fd3e9d69c15'
MODEL_SHA256 = '79cca1a2fc7ef81e325a3071a5f26cfec69203ef2c63177549065cdc1022c373'
REFERENCE_VERSION = 1
QURAN_TRANSCRIPT = '0.7.1'


def hf_url(path):
    return f'https://huggingface.co/{REPO_ID}/resolve/{REVISION}/{path}'


def download(path):
    r = requests.get(hf_url(path), timeout=300)
    r.raise_for_status()
    return r.content


def write(name, data, mode='wb'):
    os.makedirs(pipeline.RESOURCES, exist_ok=True)
    with open(os.path.join(pipeline.RESOURCES, name), mode) as f:
        f.write(data)


def mel_filters_bytes():
    from faster_whisper.feature_extractor import FeatureExtractor
    mel = np.asarray(FeatureExtractor(feature_size=80).mel_filters, dtype='<f4')
    assert mel.shape == (80, 201), mel.shape
    return np.ascontiguousarray(mel).tobytes()


def smoke_check():
    """Load the written model with onnxruntime and run one 1 s window of zeros."""
    import onnxruntime
    session = pipeline.load_session()
    event = pipeline.run_window(session, np.zeros(pipeline.SAMPLE_RATE, np.float32), 0)
    assert event['windowEndMs'] == 1000, event
    print(f'smoke check ok (onnxruntime {onnxruntime.__version__}): {len(event["symbols"])} symbols on 1 s of silence')


def main():
    model = download('onnx/model-int8.onnx')
    digest = hashlib.sha256(model).hexdigest()
    if digest != MODEL_SHA256:
        sys.exit(f'model sha256 mismatch: got {digest}, want {MODEL_SHA256}')
    config = json.loads(download('config.json'))
    phonemes = config['phonemes']
    assert len(phonemes) == 42 and all(len(p) == 1 for p in phonemes)
    write(pipeline.MODEL_FILE, model)
    write('phonemes.json', json.dumps(phonemes, ensure_ascii=False, indent=1) + '\n', 'w')
    write('mel_filters.f32', mel_filters_bytes())
    manifest = {'model_sha256': digest, 'model_revision': REVISION,
                'reference_version': REFERENCE_VERSION, 'quran_transcript': QURAN_TRANSCRIPT}
    write('manifest.json', json.dumps(manifest, indent=1) + '\n', 'w')
    print(f'wrote {pipeline.MODEL_FILE} ({len(model) / 1e6:.1f} MB), phonemes.json, mel_filters.f32, manifest.json')
    smoke_check()


if __name__ == '__main__':
    main()
