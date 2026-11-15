
import { api } from '../client';
import { readSseEvents, streamExplanation } from '../explainStream';

jest.mock('../../config', () => ({ config: { apiBaseUrl: 'http://api.test' } }));
jest.mock('../client', () => ({ api: jest.fn() }));
jest.mock('../supabase', () => ({
  supabase: { auth: { getSession: jest.fn(async () => ({ data: { session: null } })) } },
}));

const apiMock = api as jest.Mock;

/** A stand-in for RN's XMLHttpRequest that plays back scripted progress chunks. */
class FakeXhr {
  static last: FakeXhr | null = null;
  method = '';
  url = '';
  headers: Record<string, string> = {};
  status = 200;
  responseText = '';
  onprogress: (() => void) | null = null;
  onloadend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  aborted = false;

  constructor(readonly script: Script) {
    FakeXhr.last = this;
  }

  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }

  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }

  send() {
    for (const chunk of this.script.chunks) {
      this.responseText += chunk;
      this.onprogress?.();
    }
    this.status = this.script.status ?? 200;
    if (this.script.end !== false) this.onloadend?.();
  }

  abort() {
    this.aborted = true;
  }
}

type Script = { chunks: string[]; status?: number; end?: boolean };
let script: Script = { chunks: [] };
const Original = globalThis.XMLHttpRequest;

const event = (name: string, data: unknown) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;

beforeEach(() => {
  apiMock.mockReset();
  script = { chunks: [] };
  globalThis.XMLHttpRequest = function () {
    return new FakeXhr(script);
  } as unknown as typeof XMLHttpRequest;
});

afterAll(() => {
  globalThis.XMLHttpRequest = Original;
});

describe('readSseEvents', () => {
  it('reads every complete event and keeps the unfinished one', () => {
    const buffer = `${event('delta', { text: 'The root ' })}event: delta\ndata: {"text":"is`;
    expect(readSseEvents(buffer)).toEqual({
      events: [{ event: 'delta', data: '{"text":"The root "}' }],
      rest: 'event: delta\ndata: {"text":"is',
    });
  });

  it('normalises CRLF and keeps a multi-line data payload whole', () => {
    const { events } = readSseEvents('event: note\r\ndata: {"a":\r\ndata: 1}\r\n\r\n');
    expect(events).toEqual([{ event: 'note', data: '{"a":\n1}' }]);
  });

  it('skips a frame with no data, such as a heartbeat', () => {
    expect(readSseEvents(': keep-alive\n\n').events).toEqual([]);
  });
});

describe('streamExplanation', () => {
  it('reports each piece and resolves with the checked note', async () => {
    script = {
      chunks: [
        event('delta', { text: 'The root ' }),
        event('delta', { text: 'is about praise.' }),
        event('note', { explanation: { text: 'The root is about praise.', model: 'm' } }),
      ],
    };
    const deltas: string[] = [];
    const note = await streamExplanation('1:2:1', { onDelta: (t) => deltas.push(t) });

    expect(deltas).toEqual(['The root ', 'is about praise.']);
    expect(note).toEqual({ text: 'The root is about praise.', model: 'm' });
    expect(FakeXhr.last?.url).toBe('http://api.test/v1/words/1:2:1/explanation');
    expect(FakeXhr.last?.headers.Accept).toBe('text/event-stream');
  });

  it('says to start over when the first try was rejected', async () => {
    script = {
      chunks: [
        event('delta', { text: 'The root is about غياب.' }),
        event('reset', {}),
        event('delta', { text: 'The root is about praise.' }),
        event('note', { explanation: { text: 'The root is about praise.', model: 'm' } }),
      ],
    };
    const seen: string[] = [];
    const note = await streamExplanation('1:2:1', {
      onDelta: (t) => seen.push(t),
      onReset: () => seen.push('|'),
    });
    expect(seen).toEqual(['The root is about غياب.', '|', 'The root is about praise.']);
    expect(note?.text).toBe('The root is about praise.');
  });

  it('rejects with the status and code the server sent', async () => {
    script = {
      chunks: [event('error', { status: 429, code: 'explain_limit', message: 'Too many.' })],
    };
    await expect(streamExplanation('1:2:1')).rejects.toMatchObject({
      status: 429,
      code: 'explain_limit',
      message: 'Too many.',
    });
  });

  it('rejects a stream that ends without a note', async () => {
    script = { chunks: [event('delta', { text: 'The root ' })] };
    await expect(streamExplanation('1:2:1')).rejects.toMatchObject({ status: 502 });
  });

  it('falls back to the plain request when the token is stale', async () => {
    script = { chunks: [], status: 401 };
    apiMock.mockResolvedValue({ explanation: { text: 'A stored note.', model: 'm' } });
    await expect(streamExplanation('1:2:1')).resolves.toEqual({
      text: 'A stored note.',
      model: 'm',
    });
    expect(apiMock).toHaveBeenCalledWith('/v1/words/1:2:1/explanation', {
      method: 'POST',
      timeoutMs: 90_000,
    });
  });

  it('reports offline when the request cannot be sent', async () => {
    script = { chunks: [], end: false };
    const pending = streamExplanation('1:2:1');
    await Promise.resolve();
    FakeXhr.last?.onerror?.();
    await expect(pending).rejects.toMatchObject({ status: 0, code: 'offline' });
  });
});
