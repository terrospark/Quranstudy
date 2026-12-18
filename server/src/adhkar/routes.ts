import type { FastifyInstance } from 'fastify';
import type { AdhkarAudioManifest } from './audio.js';

/** Public: where the recording of each dhikr of Ḥiṣn al-Muslim is. File locations only, no text. */
export async function publicAdhkarRoutes(app: FastifyInstance, audio: AdhkarAudioManifest) {
  app.get('/adhkar/audio', async (_req, reply) => {
    void reply.header('cache-control', 'public, max-age=3600');
    return { base_url: audio.baseUrl, ids: audio.ids };
  });
}
