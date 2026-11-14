export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatOptions {
  /** Overrides the client's default model, e.g. `anthropic/claude-haiku-4.5`. */
  model?: string;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}

export class OpenRouterError extends Error {
  constructor(
    readonly status: number,
    detail: string,
  ) {
    super(`OpenRouter returned HTTP ${status}${detail ? `: ${detail}` : ''}`);
    this.name = 'OpenRouterError';
  }
}

export interface OpenRouterClientOptions {
  apiKey: string;
  baseUrl?: string;
  model: string;
  /** Tried in order if `model` errors or is unavailable (OpenRouter `models` routing). */
  fallbackModels?: string[];
  /** `deny` restricts routing to providers that do not store or train on prompts. */
  dataCollection?: 'allow' | 'deny';
  /** Sent as HTTP-Referer / X-Title so usage is attributed to the app on openrouter.ai. */
  appUrl?: string;
  appName?: string;
  fetch?: typeof fetch;
}

interface CompletionBody {
  model?: string;
  choices?: { message?: { content?: string | null } }[];
  error?: { message?: string };
}

/** Minimal OpenRouter (OpenAI-compatible) chat-completions client. Server-side only. */
export class OpenRouterClient {
  private readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;

  constructor(private readonly opts: OpenRouterClientOptions) {
    this.baseUrl = (opts.baseUrl ?? 'https://openrouter.ai/api/v1').replace(/\/+$/, '');
    this.fetchFn = opts.fetch ?? fetch;
  }

  private routing(primary: string): { model: string } | { models: string[] } {
    const fallbacks = (this.opts.fallbackModels ?? []).filter((m) => m !== primary);
    return fallbacks.length > 0 ? { models: [primary, ...fallbacks] } : { model: primary };
  }

  async chat(messages: ChatMessage[], options: ChatOptions = {}): Promise<string> {
    const headers: Record<string, string> = {
      authorization: `Bearer ${this.opts.apiKey}`,
      'content-type': 'application/json',
    };
    if (this.opts.appUrl) headers['http-referer'] = this.opts.appUrl;
    if (this.opts.appName) headers['x-title'] = this.opts.appName;

    const res = await this.fetchFn(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      signal: options.signal,
      body: JSON.stringify({
        ...this.routing(options.model ?? this.opts.model),
        messages,
        provider: this.opts.dataCollection
          ? { data_collection: this.opts.dataCollection }
          : undefined,
        temperature: options.temperature,
        max_tokens: options.maxTokens,
      }),
    });

    const body = (await res.json().catch(() => ({}))) as CompletionBody;
    if (!res.ok) throw new OpenRouterError(res.status, body.error?.message ?? '');

    const text = body.choices?.[0]?.message?.content;
    if (typeof text !== 'string') throw new OpenRouterError(res.status, 'empty completion');
    return text;
  }
}
