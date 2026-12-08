# tajweed-v2 model: licence and attribution

`tajweed-v2-int8.onnx` is redistributed unchanged from **Hisnlabs/tajweed-v2** (`onnx/model-int8.onnx`).

- Model card: https://huggingface.co/Hisnlabs/tajweed-v2
- Revision: `b3b0503d32b4d9a8a0447880b4564fd3e9d69c15`
- sha256: `79cca1a2fc7ef81e325a3071a5f26cfec69203ef2c63177549065cdc1022c373`
- Licence: Apache-2.0, full text in `tajweed-v2-LICENSE.txt` (https://www.apache.org/licenses/LICENSE-2.0)

Built from:

- Base model `tarteel-ai/whisper-base-ar-quran`: Apache-2.0
- Teacher model `obadx/muaalem-model-v3_2`: MIT
- Phonetizer `quran-transcript` 0.7.1 (used to make the reference sounds): MIT, bundling the Tanzil Quran text under CC BY 3.0 (licence in `quran-transcript-LICENSE.txt`)
- Mel filters: `faster-whisper` 1.2.1 (`FeatureExtractor`): MIT
