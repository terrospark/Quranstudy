# Notices

The recitation engine bundles and uses third-party work. Keep this file next to the tooling and the licence
and attribution of the model next to the model file.

## Model (bundled in `mobile/modules/jariya-recite/ios/Resources/tajweed-v2-int8.onnx`)

- **Hisnlabs/tajweed-v2**, `onnx/model-int8.onnx`: https://huggingface.co/Hisnlabs/tajweed-v2
  - Revision `b3b0503d32b4d9a8a0447880b4564fd3e9d69c15`
  - sha256 `79cca1a2fc7ef81e325a3071a5f26cfec69203ef2c63177549065cdc1022c373`
  - Licence: Apache-2.0 (https://www.apache.org/licenses/LICENSE-2.0)
- Base model: `tarteel-ai/whisper-base-ar-quran`, Apache-2.0
- Teacher model: `obadx/muaalem-model-v3_2`, MIT
- Phonetizer (reference sounds and `vendor/imam.py`): `quran-transcript` 0.7.1, MIT

## Mel filters

`mel_filters.f32` is the 80-bin filter bank of `faster-whisper` 1.2.1 (`FeatureExtractor`), MIT.

## Vendored code

`vendor/imam.py` is copied unchanged from the tajweed-v2 model repository (rule engine that maps the phonetizer's
output to per-word spans). It is used only by the offline generator, not shipped in the app.
