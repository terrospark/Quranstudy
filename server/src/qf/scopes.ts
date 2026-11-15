export type ScopeMode = 'legacy' | 'granular';

/**
 * Scopes for the client-credentials token.
 *
 * - legacy: credentials granted the single `content` scope.
 * - granular: newer credentials granted `content.<group>.read` scopes. We request only the
 *   groups Jariya reads (text/word data, tafsir, translations, audio, metadata such as languages).
 *
 * Mapping taken from the operation catalog in the official @quranjs/api SDK (v3.17.2).
 */
export function scopeFor(mode: ScopeMode): string {
  if (mode === 'legacy') return 'content';
  return [
    'content.quran.read',
    'content.tafsirs.read',
    'content.translations.read',
    'content.audio.read',
    'content.metadata.read',
  ].join(' ');
}
