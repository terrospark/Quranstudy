import { describe, expect, it } from 'vitest';
import { ChatError } from '../../src/llm/chat.js';
import { LocalChatClient, readEvents } from '../../src/llm/localChatClient.js';
import { createFakeFetch, json } from '../helpers/fakeFetch.js';

const ok = (content: string) => json({ choices: [{ message: { content } }] });

describe('LocalChatClient', () => {
  it('posts to /chat/completions with no auth, the default model and no vendor fields', async () => {
    const fake = createFakeFetch(() => ok('salaam'));
    const client = new LocalChatClient({
      baseUrl: 'http://127.0.0.1:11434/v1/',
      model: 'qwen2.5:7b-instruct',
      fetch: fake.fetch,
    });
    await expect(client.chat([{ role: 'user', content: 'hi' }])).resolves.toBe('salaam');

    const call = fake.calls[0]!;
    expect(call.url).toBe('http://127.0.0.1:11434/v1/chat/completions');
    expect(call.method).toBe('POST');
    expect(call.headers['authorization']).toBeUndefined();
    expect(JSON.parse(call.body!)).toMatchObject({
      model: 'qwen2.5:7b-instruct',
      messages: [{ role: 'user', content: 'hi' }],
    });
  });

  it('sends a bearer token only when the local server asks for one', async () => {
    const fake = createFakeFetch(() => ok('x'));
    const client = new LocalChatClient({
      baseUrl: 'http://llm.internal:8080/v1',
      model: 'a',
      apiKey: 'local-secret',
      fetch: fake.fetch,
    });
    await client.chat([{ role: 'user', content: 'hi' }]);
    expect(fake.calls[0]!.headers['authorization']).toBe('Bearer local-secret');
  });

  it('lets a call override the model and set sampling', async () => {
    const fake = createFakeFetch(() => ok('x'));
    const client = new LocalChatClient({ baseUrl: 'http://llm/v1', model: 'a', fetch: fake.fetch });
    await client.chat([{ role: 'user', content: 'hi' }], {
      model: 'b',
      maxTokens: 50,
      temperature: 0.2,
    });
    expect(JSON.parse(fake.calls[0]!.body!)).toMatchObject({
      model: 'b',
      max_tokens: 50,
      temperature: 0.2,
    });
  });

  it('throws ChatError with the upstream message on a non-2xx', async () => {
    const fake = createFakeFetch(() => json({ error: { message: 'model not found' } }, 404));
    const client = new LocalChatClient({ baseUrl: 'http://llm/v1', model: 'a', fetch: fake.fetch });
    const err = await client.chat([{ role: 'user', content: 'hi' }]).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ChatError);
    expect((err as ChatError).status).toBe(404);
    expect((err as Error).message).toContain('model not found');
  });

  it('throws when the completion has no text', async () => {
    const fake = createFakeFetch(() => json({ choices: [] }));
    const client = new LocalChatClient({ baseUrl: 'http://llm/v1', model: 'a', fetch: fake.fetch });
    await expect(client.chat([{ role: 'user', content: 'hi' }])).rejects.toThrow(
      /empty completion/,
    );
  });

  it('passes the abort signal to fetch', async () => {
    const fake = createFakeFetch(() => ok('x'));
    let seen: AbortSignal | undefined;
    const spy = ((input: string | URL | Request, init?: RequestInit) => {
      seen = init?.signal ?? undefined;
      return fake.fetch(input, init);
    }) as typeof fetch;
    const client = new LocalChatClient({ baseUrl: 'http://llm/v1', model: 'a', fetch: spy });
    const signal = AbortSignal.timeout(1000);
    await client.chat([{ role: 'user', content: 'hi' }], { signal });
    expect(seen).toBe(signal);
  });
});

/** A `text/event-stream` response body, cut into the chunks the network would deliver. */
function sse(chunks: string[], status = 200) {
  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk));
        controller.close();
      },
    }),
    { status, headers: { 'content-type': 'text/event-stream' } },
  );
}

const piece = (text: string) => `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`;

describe('LocalChatClient.stream', () => {
  it('asks for a stream and yields each piece in order', async () => {
    const fake = createFakeFetch(() => sse([piece('The root '), piece('is about mercy.')]));
    const client = new LocalChatClient({ baseUrl: 'http://llm/v1', model: 'a', fetch: fake.fetch });
    const pieces: string[] = [];
    for await (const text of client.stream([{ role: 'user', content: 'hi' }])) pieces.push(text);

    expect(pieces).toEqual(['The root ', 'is about mercy.']);
    expect(JSON.parse(fake.calls[0]!.body!)).toMatchObject({ model: 'a', stream: true });
  });

  it('reads a piece cut across two network chunks', async () => {
    const whole = piece('mercy');
    const fake = createFakeFetch(() => sse([whole.slice(0, 20), whole.slice(20)]));
    const client = new LocalChatClient({ baseUrl: 'http://llm/v1', model: 'a', fetch: fake.fetch });
    const pieces: string[] = [];
    for await (const text of client.stream([{ role: 'user', content: 'hi' }])) pieces.push(text);
    expect(pieces).toEqual(['mercy']);
  });

  it('stops at [DONE] and ignores the events after it', async () => {
    const fake = createFakeFetch(() =>
      sse([piece('one'), 'data: [DONE]\n\n', piece('never')]),
    );
    const client = new LocalChatClient({ baseUrl: 'http://llm/v1', model: 'a', fetch: fake.fetch });
    const pieces: string[] = [];
    for await (const text of client.stream([{ role: 'user', content: 'hi' }])) pieces.push(text);
    expect(pieces).toEqual(['one']);
  });

  it('reads a last event that has no newline after it', async () => {
    const fake = createFakeFetch(() => sse([piece('one'), piece('two').trimEnd()]));
    const client = new LocalChatClient({ baseUrl: 'http://llm/v1', model: 'a', fetch: fake.fetch });
    const pieces: string[] = [];
    for await (const text of client.stream([{ role: 'user', content: 'hi' }])) pieces.push(text);
    expect(pieces).toEqual(['one', 'two']);
  });

  it('throws ChatError with the upstream message on a non-2xx', async () => {
    const fake = createFakeFetch(() => json({ error: { message: 'model not found' } }, 404));
    const client = new LocalChatClient({ baseUrl: 'http://llm/v1', model: 'a', fetch: fake.fetch });
    const drain = async () => {
      for await (const text of client.stream([{ role: 'user', content: 'hi' }])) void text;
    };
    await expect(drain()).rejects.toThrow(/model not found/);
  });

  it('throws when the stream carries no text at all', async () => {
    const fake = createFakeFetch(() => sse([piece(''), 'data: [DONE]\n\n']));
    const client = new LocalChatClient({ baseUrl: 'http://llm/v1', model: 'a', fetch: fake.fetch });
    const drain = async () => {
      for await (const text of client.stream([{ role: 'user', content: 'hi' }])) void text;
    };
    await expect(drain()).rejects.toThrow(/empty completion/);
  });
});

describe('readEvents', () => {
  it('keeps an unfinished line for the next chunk and skips what it cannot read', () => {
    const buffer = `data: {"choices":[{"delta":{"content":"The "}}]}\nnot json\ndata: {"choi`;
    expect(readEvents(buffer)).toEqual({
      pieces: ['The '],
      rest: 'data: {"choi',
    });
  });

  it('reads [DONE] as the end marker', () => {
    expect(readEvents('data: [DONE]\n').pieces).toEqual(['\u0000done']);
  });
});
