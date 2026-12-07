import { randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { parseInput } from '../http.js';

/**
 * Requests the batch route makes on a caller's behalf carry this header with a secret made at start-up,
 * so they skip the rate limit (the batch itself was already counted). Not guessable from outside.
 */
export const INTERNAL_HEADER = 'x-jariya-internal';

export function internalKey() {
  const key = randomUUID();
  return {
    key,
    isInternal: (req: Pick<FastifyRequest, 'headers'>) => req.headers[INTERNAL_HEADER] === key,
  };
}

export const MAX_BATCH = 8;

/** Signed-in reads only: the account and one learner's data. No nested batches, no writes. */
const READ_PATH = /^\/v1\/(me|learners\/[0-9a-f-]{36}\/[a-z0-9/_-]+)(\?[a-z0-9=&:._-]*)?$/i;

const batchBody = z.object({
  paths: z
    .array(z.string().max(300).regex(READ_PATH, 'not a path this batch can read'))
    .min(1)
    .max(MAX_BATCH),
});

function jsonOrNull(text: string): unknown {
  try {
    return text ? (JSON.parse(text) as unknown) : null;
  } catch {
    return null;
  }
}

export interface BatchItem {
  status: number;
  body: unknown;
}

/**
 * POST /batch { paths } → { results: { [path]: { status, body } } }
 *
 * Start-up asks for the account and Today's learner data at once: one round trip instead of six. Each
 * path is answered by its own GET route, run in this process with the caller's own Authorization, so
 * sign-in, child-device rules and row-level security apply exactly as if it were asked for alone.
 */
export async function batchRoutes(app: FastifyInstance, internal: { key: string }) {
  app.post('/batch', async (req) => {
    const { paths } = parseInput(app, batchBody, req.body);
    const authorization = req.headers.authorization ?? '';
    const unique = [...new Set(paths)];
    const answers = await Promise.all(
      unique.map(async (path): Promise<[string, BatchItem]> => {
        const res = await app.inject({
          method: 'GET',
          url: path,
          headers: { authorization, accept: 'application/json', [INTERNAL_HEADER]: internal.key },
        });
        return [path, { status: res.statusCode, body: jsonOrNull(res.body) }];
      }),
    );
    return { results: Object.fromEntries(answers) };
  });
}
