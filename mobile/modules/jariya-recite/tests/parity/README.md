# Parity fixtures

Written by `python tools/recite/make_fixtures.py` (Python `pipeline.py` is the reference; the Swift port in
`ios/Core` must reproduce these). All numbers are little-endian.

| File | Content |
| --- | --- |
| `mel_in.f32` | 3.8 s of 16 kHz mono float32, no header: seeded sines plus noise. Already "padded" length: it goes straight into `log_mel`, which does not pad. |
| `mel_out.f32` | `log_mel(mel_in)`: a 4-byte `uint32` frame count `F`, then `80 * F` float32 values, row-major `[80][F]` (mel bin major, frame minor). |
| `ctc_in.f32` | Model log-probabilities for one real 3.0 s window: a 4-byte `uint32` frame count `T`, then `T * 43` float32 values, row-major `[T][43]` (index 0 = blank). |
| `ctc_out.json` | `{"frames": T, "symbols": [{"s", "p", "ms"}]}`: `ctc_greedy(ctc_in)` with the model's phonemes (`ios/Resources/phonemes.json`). `ms` is `(t + 0.5) * 20 - 400`, relative to the start of the unpadded window. |

The frame count lives in a 4-byte header (not in the file name) so each file is self-describing; read it first, then
the floats. Suggested tolerances for the Swift test: mel values within 1e-4 of `mel_out`, same symbol sequence and
`ms` for `ctc_out`, `p` within 1e-5.
