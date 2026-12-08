"""Download the pinned tajweed-v2 ONNX model and write the files the phone bundles.

  python tools/recite/fetch_model.py

Writes into mobile/modules/jariya-recite/ios/Resources/:
  tajweed-v2-int8.onnx   the model (sha256 checked)
  phonemes.json          the model's 42 output symbols (index 1..42; 0 is the CTC blank)
  mel_filters.f32        faster-whisper's 80-bin mel filter bank, float32 little-endian, row-major [80][201]
  manifest.json          what was bundled
  tajweed-v2-LICENSE.txt Apache-2.0 text for the model (the model repo ships no LICENSE file at the pinned
                         revision, so the standard text vendored in vendor/APACHE-2.0.txt)
  tajweed-v2-NOTICE.md   attribution for the model and what it was built from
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


NOTICE_TEXT = '''# tajweed-v2 model: licence and attribution

`tajweed-v2-int8.onnx` is redistributed unchanged from **Hisnlabs/tajweed-v2** (`onnx/model-int8.onnx`).

- Model card: https://huggingface.co/Hisnlabs/tajweed-v2
- Revision: `{revision}`
- sha256: `{sha256}`
- Licence: Apache-2.0, full text in `tajweed-v2-LICENSE.txt` (https://www.apache.org/licenses/LICENSE-2.0)

Built from:

- Base model `tarteel-ai/whisper-base-ar-quran`: Apache-2.0
- Teacher model `obadx/muaalem-model-v3_2`: MIT
- Phonetizer `quran-transcript` {quran_transcript} (used to make the reference sounds): MIT, bundling the Tanzil Quran text under CC BY 3.0 (licence in `quran-transcript-LICENSE.txt`)
- Mel filters: `faster-whisper` 1.2.1 (`FeatureExtractor`): MIT
'''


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


def licence_text():
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'vendor', 'APACHE-2.0.txt'), 'rb') as f:
        return f.read()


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
    write('tajweed-v2-LICENSE.txt', licence_text())
    write('tajweed-v2-NOTICE.md', NOTICE_TEXT.format(revision=REVISION, sha256=digest, quran_transcript=QURAN_TRANSCRIPT), 'w')
    print(f'wrote {pipeline.MODEL_FILE} ({len(model) / 1e6:.1f} MB), phonemes.json, mel_filters.f32, manifest.json, licence and notice')
    smoke_check()


if __name__ == '__main__':
    main()
