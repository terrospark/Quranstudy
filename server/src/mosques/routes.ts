import rateLimit from '@fastify/rate-limit';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { parseInput } from '../http.js';
import { MosquesUnavailable, type MosqueFinder } from './overpass.js';

/** Two decimals is about 1 km. The app rounds before sending; anything finer is refused. */
const rounded = (limit: number) =>
  z
    .number()
    .min(-limit)
    .max(limit)
    .refine((v) => Number(v.toFixed(2)) === v, { message: 'send at most 2 decimals' });

const place = z.strictObject({ lat: rounded(90), lon: rounded(180) });

/**
 * Public, and needs no sign-in: the place is never tied to a Learner. It comes in the body, since
 * a web address can end up in a log, and nothing here writes it down.
 */
export async function mosqueRoutes(app: FastifyInstance, finder: MosqueFinder) {
  await app.register(rateLimit, { max: 20, timeWindow: '1 minute' });
  app.post('/nearby', async (req, reply) => {
    void reply.header('cache-control', 'no-store');
    const { lat, lon } = parseInput(app, place, req.body);
    try {
      return { mosques: await finder.near(lat, lon) };
    } catch (e) {
      if (!(e instanceof MosquesUnavailable)) throw e;
      return reply.status(503).send({
        error: { code: 'mosques_unavailable', message: 'The mosque map is not answering' },
      });
    }
  });
}
