import { describe, expect, it } from 'vitest';
import { OpenRouterClient, OpenRouterError } from '../../src/llm/openRouterClient.js';
import { createFakeFetch, json } from '../helpers/fakeFetch.js';

const ok = (content: string) => json({ choices: [{ message: { content } }] });

describe('OpenRouterClient', () => {
  it('posts to /chat/completions with bearer auth, default model and attribution headers', async () => {
    const fake = createFakeFetch(() => ok('salaam'));
    const client = new OpenRouterClient({
      apiKey: 'sk-or-test',
      baseUrl: 'https://or.example/api/v1/',
      model: 'vendor/default',
      appUrl: 'https://jariya.example',
      appName: 'Jariya',
      fetch: fake.fetch,
    });
    await expect(client.chat([{ role: 'user', content: 'hi' }])).resolves.toBe('salaam');

    const call = fake.calls[0]!;
    expect(call.url).toBe('https://or.example/api/v1/chat/completions');
    expect(call.method).toBe('POST');
    expect(call.headers['authorization']).toBe('Bearer sk-or-test');
    expect(call.headers['http-referer']).toBe('https://jariya.example');
    expect(call.headers['x-title']).toBe('Jariya');
    expect(JSON.parse(call.body!)).toMatchObject({
      model: 'vendor/default',
      messages: [{ role: 'user', content: 'hi' }],
    });
  });

  it('lets a call override the model', async () => {
    const fake = createFakeFetch(() => ok('x'));
    const client = new OpenRouterClient({ apiKey: 'k', model: 'a/b', fetch: fake.fetch });
    await client.chat([{ role: 'user', content: 'hi' }], { model: 'c/d', maxTokens: 50 });
    expect(JSON.parse(fake.calls[0]!.body!)).toMatchObject({ model: 'c/d', max_tokens: 50 });
  });

  it('throws OpenRouterError with the upstream message on a non-2xx', async () => {
    const fake = createFakeFetch(() => json({ error: { message: 'No credits' } }, 402));
    const client = new OpenRouterClient({ apiKey: 'k', model: 'a/b', fetch: fake.fetch });
    const err = await client.chat([{ role: 'user', content: 'hi' }]).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(OpenRouterError);
    expect((err as OpenRouterError).status).toBe(402);
    expect((err as Error).message).toContain('No credits');
  });

  it('throws when the completion has no text', async () => {
    const fake = createFakeFetch(() => json({ choices: [] }));
    const client = new OpenRouterClient({ apiKey: 'k', model: 'a/b', fetch: fake.fetch });
    await expect(client.chat([{ role: 'user', content: 'hi' }])).rejects.toThrow(
      /empty completion/,
    );
  });

  it('sends an ordered models list when fallbacks are set, without repeating the primary', async () => {
    const fake = createFakeFetch(() => ok('x'));
    const client = new OpenRouterClient({
      apiKey: 'k',
      model: 'a/primary',
      fallbackModels: ['b/second', 'a/primary', 'c/third'],
      fetch: fake.fetch,
    });
    await client.chat([{ role: 'user', content: 'hi' }]);
    const sent = JSON.parse(fake.calls[0]!.body!);
    expect(sent.models).toEqual(['a/primary', 'b/second', 'c/third']);
    expect(sent.model).toBeUndefined();
  });

  it('sends a plain model when there are no fallbacks', async () => {
    const fake = createFakeFetch(() => ok('x'));
    const client = new OpenRouterClient({ apiKey: 'k', model: 'a/b', fetch: fake.fetch });
    await client.chat([{ role: 'user', content: 'hi' }]);
    const sent = JSON.parse(fake.calls[0]!.body!);
    expect(sent.model).toBe('a/b');
    expect(sent.models).toBeUndefined();
  });

  it('asks OpenRouter to avoid providers that store or train on prompts', async () => {
    const fake = createFakeFetch(() => ok('x'));
    const client = new OpenRouterClient({
      apiKey: 'k',
      model: 'a/b',
      dataCollection: 'deny',
      fetch: fake.fetch,
    });
    await client.chat([{ role: 'user', content: 'hi' }]);
    expect(JSON.parse(fake.calls[0]!.body!).provider).toEqual({ data_collection: 'deny' });
  });
});
