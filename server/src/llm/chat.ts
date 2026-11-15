/** Shapes shared by every model client. Independent of which runtime serves the model. */

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatOptions {
  /** Overrides the client's default model, e.g. a different local build. */
  model?: string;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}

/** A model call failed. `status` is the upstream HTTP status, or 0 when there was no answer. */
export class ChatError extends Error {
  constructor(
    readonly status: number,
    detail: string,
  ) {
    super(`Model server returned HTTP ${status}${detail ? `: ${detail}` : ''}`);
    this.name = 'ChatError';
  }
}

/** What "Explain this word" needs from a model: a name for the record, one completion call. */
export interface ChatClient {
  /** Stored beside each note, so a model change is visible in the data. */
  readonly model: string;
  chat(messages: ChatMessage[], options?: ChatOptions): Promise<string>;
  /**
   * The same answer, in pieces as the model writes it. Optional: without it the route sends the
   * whole note at once.
   */
  stream?(messages: ChatMessage[], options?: ChatOptions): AsyncIterable<string>;
}
