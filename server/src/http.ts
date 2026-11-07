import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';
import { AuthError, type AuthUser, type TokenVerifier } from './auth/verifier.js';

declare module 'fastify' {
  interface FastifyRequest {
    user: AuthUser | null;
  }
}

/** Parse and validate input; responds 400 with readable messages on failure. */
export function parseInput<T extends z.ZodType>(
  app: FastifyInstance,
  schema: T,
  data: unknown,
): z.infer<T> {
  const r = schema.safeParse(data ?? {});
  if (!r.success) {
    throw app.httpErrors.badRequest(
      r.error.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; '),
    );
  }
  return r.data;
}

/** Adds a preHandler that requires a valid Supabase access token. */
export function requireAuth(app: FastifyInstance, verify: TokenVerifier) {
  app.decorateRequest('user', null);
  app.addHook('preHandler', async (req: FastifyRequest, reply: FastifyReply) => {
    const header = req.headers.authorization ?? '';
    const match = /^Bearer\s+(.+)$/i.exec(header);
    if (!match) {
      return reply
        .status(401)
        .send({ error: { code: 'unauthorized', message: 'Sign in required' } });
    }
    try {
      req.user = await verify(match[1]!);
    } catch (e) {
      if (e instanceof AuthError) {
        return reply
          .status(401)
          .send({ error: { code: 'unauthorized', message: 'Session expired, please sign in' } });
      }
      throw e;
    }
  });
}

export function currentUser(req: FastifyRequest): AuthUser {
  if (!req.user) throw new Error('requireAuth hook missing');
  return req.user;
}
