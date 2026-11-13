import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/config.js';
import { createContentDeps } from '../../src/content/index.js';

process.loadEnvFile?.('.env');
const deps = createContentDeps(loadConfig());

describe.skipIf(!deps)('Quran Foundation live API', () => {
  it('lists 114 chapters', async () => {
    const body = (await deps!.client.get('/chapters', { language: 'en' })) as {
      chapters: unknown[];
    };
    expect(body.chapters).toHaveLength(114);
  });

  it('returns word-by-word data for 1:1 with the fields the app reads', async () => {
    const body = (await deps!.client.get('/verses/by_key/1:1', {
      words: 'true',
      word_fields: 'text_uthmani,text_indopak,verse_key,location',
      fields: 'text_uthmani',
    })) as { verse: { text_uthmani: string; words: Record<string, unknown>[] } };
    expect(body.verse.text_uthmani.length).toBeGreaterThan(0);
    const w = body.verse.words[0]!;
    for (const field of [
      'text_uthmani',
      'translation',
      'transliteration',
      'audio_url',
      'line_number',
      'page_number',
    ]) {
      expect(w, `word field ${field}`).toHaveProperty(field);
    }
  });
});
