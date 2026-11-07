import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { parseInput } from '../http.js';
import { isValidDate } from '../progress/dates.js';
import { reflectionFor, type Reflections } from './reflections.js';

/** Public: the reflection of the day, an ayah reference only (no Quran text). */
export async function publicReflectionRoutes(app: FastifyInstance, list: Reflections) {
  app.get('/reflection', async (req, reply) => {
    const { date } = parseInput(
      app,
      z.object({ date: z.string().refine(isValidDate, 'must be a valid YYYY-MM-DD date') }),
      req.query,
    );
    void reply.header('cache-control', 'public, max-age=3600');
    return reflectionFor(list, date);
  });
}
