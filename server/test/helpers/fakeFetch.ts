export interface RecordedRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string | undefined;
  redirect?: RequestInit['redirect'];
}

type Handler = (req: RecordedRequest) => Response | Promise<Response>;

/** A tiny programmable fetch double that records every request. */
export function createFakeFetch(handler: Handler) {
  const calls: RecordedRequest[] = [];
  const fetchFn = async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const headers: Record<string, string> = {};
    const requestHeaders = new Headers(input instanceof Request ? input.headers : undefined);
    new Headers(init?.headers).forEach((v, k) => requestHeaders.set(k, v));
    requestHeaders.forEach((v, k) => (headers[k] = v));
    const req: RecordedRequest = {
      url,
      method: init?.method ?? 'GET',
      headers,
      body: init?.body == null ? undefined : String(init.body),
      ...(init?.redirect ? { redirect: init.redirect } : {}),
    };
    calls.push(req);
    return handler(req);
  };
  return { fetch: fetchFn as typeof fetch, calls };
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
