# Self-hosting the "Explain this word" model

"Explain this word" is the only part of Jariya that needs a language model. The model runs **on
your own host**, behind an OpenAI-compatible HTTP API, so a word's reference data never leaves the
deployment. See [`PRIVACY.md`](PRIVACY.md) for what is sent (only Quran reference data — never
account, learner or child data).

The server does not bundle a model. It only talks to a local endpoint; anything that speaks
`POST {base}/chat/completions` will do.

## Option A — Ollama (simplest)

```sh
# Install: https://ollama.com/download (Linux one-liner: curl -fsSL https://ollama.com/install.sh | sh)
ollama pull qwen2.5:7b-instruct
ollama run  qwen2.5:7b-instruct "Say salaam"   # warms the model and proves it answers
curl -s http://127.0.0.1:11434/v1/models        # the API is up
```

Then in `server/.env`:

```sh
LLM_BASE_URL=http://127.0.0.1:11434/v1
LLM_MODEL=qwen2.5:7b-instruct
```

Restart the server. `POST /v1/words/:location/explanation` now works for signed-in learners. The
app asks for the note as server-sent events and shows it while it is written; any other client that
posts without `Accept: text/event-stream` gets the finished note as JSON.

### Keeping a CPU-only box fast

Most of the wait is generation, and on a laptop CPU it is the model's speed that sets it. The
server caps an answer at 220 tokens and the prompt asks for under 300 characters, so a warm note is
roughly 15–25 s on a 3B model. Three settings remove the rest of the delay:

```sh
# keep the model loaded (the default unloads it after 5 idle minutes, costing ~40 s to reload)
OLLAMA_KEEP_ALIVE=-1
# one request at a time: parallel slots split the CPU and double the context
OLLAMA_NUM_PARALLEL=1
# a short context: the prompt is ~450 tokens, so 2048 is plenty and keeps the KV cache small
printf 'FROM qwen2.5:3b-instruct\nPARAMETER num_ctx 2048\n' > Modelfile
ollama create qwen-notes -f Modelfile
```

Set `LLM_MODEL=qwen-notes` and start `ollama serve` with the two variables above. Use as many
threads as the CPU has **physical** cores (Ollama picks this itself; forcing hyperthreads with
`num_thread` was slower in testing: 7.2 vs 8.6 tokens/s on a 2-core i5).

Measured on a 2-core i5-7300U, warm, with these settings:

| model                  | tokens/s | typical note |
| ---------------------- | -------- | ------------ |
| `qwen2.5:3b-instruct`  | ~4.7     | 25–28 s      |
| `qwen2.5:1.5b-instruct`| ~8.5     | 15–22 s      |

The client does not wait for the whole note: the route streams server-sent events when it is asked
for them, so the first words appear while the model is still writing. On the box above, the first
word arrives at about 12 s (that is the prompt's prefill, not generation: a faster model does not
shorten it) and the note is complete at 19–25 s. A word that already has a stored note returns in
under a second.

The first request after a reload adds 10–30 s while the weights come off disk. If the machine is
short of RAM and swapping, everything slows down; free memory before blaming the model. The API
sends the model one tiny request when it starts, so that reload happens before anyone taps.

### Starting Ollama at login (dev laptop)

Ollama's own system service runs as the `ollama` user and does not see models made in your
`~/.ollama/models`, which is where custom models such as `quran-3b` are. Run it as a user unit
instead, so it comes back after a reboot. Put this in `~/.config/systemd/user/ollama.service`:

```ini
[Unit]
Description=Ollama (user models in ~/.ollama)
After=network-online.target

[Service]
ExecStart=/usr/bin/ollama serve
Environment=OLLAMA_KEEP_ALIVE=30m
Environment=OLLAMA_NUM_PARALLEL=1
Environment=OLLAMA_HOST=127.0.0.1:11434
Restart=on-failure

[Install]
WantedBy=default.target
```

Then run `systemctl --user daemon-reload && systemctl --user enable --now ollama`. Thirty minutes
keeps a laptop's RAM free overnight; use `-1` on a server. Ollama's OpenAI-compatible endpoint
ignores a `keep_alive` field in the request, so this has to be set on the process.


## Option B — llama.cpp, vLLM, LM Studio, …

Anything serving the OpenAI schema works. Start it, note the model name it reports, and point
`LLM_BASE_URL` at its `/v1` root:

| runtime   | typical base URL                | model name                        |
| --------- | ------------------------------- | --------------------------------- |
| llama.cpp | `http://127.0.0.1:8080/v1`      | the GGUF's name, or the path      |
| vLLM      | `http://127.0.0.1:8000/v1`      | the HF repo id, e.g. `Qwen/…`     |
| LM Studio | `http://127.0.0.1:1234/v1`      | the loaded model's identifier     |

Start the runtime before the API server if you want the feature available at boot, though nothing is
held open between calls: an HTTP request is made per explanation, so a runtime started later begins
working on the next tap.

## Choosing a model

The prompt is strict: explain only the facts given, no verses, no tafsir, plain English, and no
Arabic script of its own (the app shows the word itself). Small models miss those rules more often.
`qwen2.5:7b-instruct` is the default because it follows instructions well; larger Qwen or Gemma
builds, or a Mistral/Llama 3.1 8B+ instruct model, are better if you have the RAM/VRAM. Roughly:
7–8B wants ~8 GB of RAM (or ~6 GB of VRAM) at 4-bit; `qwen2.5:3b-instruct` runs in ~3 GB and works,
but invents Arabic forms now and then (the retry below usually fixes it).

The server validates every answer with `checkExplanation` (`server/src/words/explain.ts`). A note
that fails is discarded, retried **once** — the retry tells the model which Arabic word it was not
given, which is what makes a 3B model correct itself — and otherwise answered with
`502 explain_failed`, and the daily allowance is refunded. Rejections are logged as
`word explanation failed its check { lemma, reason, attempt }`, so watch that line after a model
change.

## Configuration

| variable         | default                     | meaning                                                        |
| ---------------- | --------------------------- | -------------------------------------------------------------- |
| `LLM_BASE_URL`   | *(empty)*                   | `/v1` root of the local server. Empty = feature off (503).      |
| `LLM_MODEL`      | `qwen2.5:7b-instruct`       | Model name passed to the runtime.                              |
| `LLM_API_KEY`    | *(empty)*                   | Only if the endpoint is fronted by token-checking proxy.       |
| `LLM_TIMEOUT_MS` | `60000`                     | A call is aborted after this long (CPU-only hosts are slow).   |

## Containers

`LLM_BASE_URL=http://127.0.0.1:…` means *the API container's own loopback*, not the host. Either:

- run Ollama in the same container/compose file and use its service name
  (`http://ollama:11434/v1`), or
- point at the host with `--add-host=host.docker.internal:host-gateway` and
  `LLM_BASE_URL=http://host.docker.internal:11434/v1`.

Set `OLLAMA_HOST=0.0.0.0` only if the runtime must listen beyond loopback — and if you do, firewall
that port: the API has no authentication of its own.

## Cost and load

Notes are cached in `word_explanations` by lemma, form, part of speech and `PROMPT_VERSION`, and
shared by every
learner, so each word form costs **one** generation ever. New generations are capped at 30 per
account per UTC day; the cap does not apply to reading an existing note. Bumping `PROMPT_VERSION`
in `server/src/words/explain.ts` invalidates the cache for every word (old rows are kept but never
read).

CPU-only hosts generate ~5–15 tokens/second; a 2–3 sentence note (capped at 220 tokens) takes
15–25 s with a 3B model or ~10 s with a 1.5B, and the first words appear at ~12 s, before the note
is finished. A GPU makes this a non-issue.
