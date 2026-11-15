import { ChatError, type ChatClient, type ChatMessage, type ChatOptions } from './chat.js';

export interface LocalChatClientOptions {
  /** Root of an OpenAI-compatible API, e.g. `http://127.0.0.1:11434/v1` (Ollama). */
  baseUrl: string;
  model: string;
  /** Only for a local server fronted by something that checks a token; most need none. */
  apiKey?: string;
  fetch?: typeof fetch;
}

interface CompletionBody {
  choices?: { message?: { content?: string | null } }[];
  error?: { message?: string };
}

interface StreamChunk {
  choices?: { delta?: { content?: string | null } }[];
  error?: { message?: string };
}

/**
 * A model that runs on our own host and speaks the OpenAI chat-completions API: Ollama,
 * llama.cpp's server, vLLM, LM Studio. The prompt never leaves the machine.
 */
export class LocalChatClient implements ChatClient {
  readonly model: string;
  private readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;

  constructor(private readonly opts: LocalChatClientOptions) {
    this.model = opts.model;
    this.baseUrl = opts.baseUrl.replace(/\/+$/, '');
    this.fetchFn = opts.fetch ?? fetch;
  }

  async chat(messages: ChatMessage[], options: ChatOptions = {}): Promise<string> {
    const res = await this.post(messages, options, false);

    const body = (await res.json().catch(() => ({}))) as CompletionBody;
    if (!res.ok) throw new ChatError(res.status, body.error?.message ?? '');

    const text = body.choices?.[0]?.message?.content;
    if (typeof text !== 'string') throw new ChatError(res.status, 'empty completion');
    return text;
  }

  /** Server-sent events from the same endpoint, `data:` lines carrying one delta each. */
  async *stream(messages: ChatMessage[], options: ChatOptions = {}): AsyncIterable<string> {
    const res = await this.post(messages, options, true);

    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as CompletionBody;
      throw new ChatError(res.status, body.error?.message ?? '');
    }
    if (!res.body) throw new ChatError(res.status, 'empty completion');

    const decoder = new TextDecoder();
    let buffer = '';
    let sawText = false;
    let ended = false;
    // A chunk from the model can hold several events, and the last one can be cut in half.
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      buffer += decoder.decode(chunk, { stream: true });
      const { pieces, rest } = readEvents(buffer);
      buffer = rest;
      for (const piece of pieces) {
        if (piece === DONE) {
          ended = true;
          break;
        }
        sawText = true;
        yield piece;
      }
      if (ended) break;
    }
    // The last event may have no newline after it.
    if (!ended && buffer.trim()) {
      for (const piece of readEvents(`${buffer}\n`).pieces) {
        if (piece === DONE) break;
        sawText = true;
        yield piece;
      }
    }
    if (!sawText) throw new ChatError(res.status, 'empty completion');
  }

  private async post(messages: ChatMessage[], options: ChatOptions, stream: boolean): Promise<Response> {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (this.opts.apiKey) headers.authorization = `Bearer ${this.opts.apiKey}`;

    return this.fetchFn(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      signal: options.signal,
      body: JSON.stringify({
        model: options.model ?? this.model,
        messages,
        temperature: options.temperature,
        max_tokens: options.maxTokens,
        ...(stream ? { stream: true } : {}),
      }),
    });
  }
}

const DONE = '\u0000done';

/**
 * The text of every complete `data:` event in `buffer`, and what is left of an unfinished line.
 * `[DONE]` comes back as the DONE marker; a malformed event is skipped rather than thrown on.
 */
export function readEvents(buffer: string): { pieces: string[]; rest: string } {
  const pieces: string[] = [];
  let rest = buffer;
  for (;;) {
    const end = rest.indexOf('\n');
    if (end < 0) break;
    const line = rest.slice(0, end).trim();
    rest = rest.slice(end + 1);
    if (!line.startsWith('data:')) continue;
    const payload = line.slice(5).trim();
    if (payload === '[DONE]') {
      pieces.push(DONE);
      continue;
    }
    try {
      const chunk = JSON.parse(payload) as StreamChunk;
      const text = chunk.choices?.[0]?.delta?.content;
      if (typeof text === 'string' && text) pieces.push(text);
    } catch {
      // An event we cannot read: the note is checked at the end anyway.
    }
  }
  return { pieces, rest };
}
