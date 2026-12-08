"""The bundled model's licence and attribution travel with it (Apache-2.0 redistribution)."""
import os

import fetch_model as fm
import pipeline


def read(name):
    with open(os.path.join(pipeline.RESOURCES, name), encoding='utf-8') as f:
        return f.read()


def test_licence_next_to_model():
    assert os.path.exists(os.path.join(pipeline.RESOURCES, pipeline.MODEL_FILE))
    text = read('tajweed-v2-LICENSE.txt')
    assert 'Apache License' in text and 'Version 2.0, January 2004' in text
    assert 'TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION' in text


def test_attribution_next_to_model():
    text = read('tajweed-v2-NOTICE.md')
    for needle in ('Hisnlabs/tajweed-v2', 'https://huggingface.co/Hisnlabs/tajweed-v2', fm.REVISION, fm.MODEL_SHA256,
                   'Apache-2.0', 'tarteel-ai/whisper-base-ar-quran', 'obadx/muaalem-model-v3_2', 'MIT',
                   'quran-transcript'):
        assert needle in text, needle
