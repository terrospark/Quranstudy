/**
 * The reciter catalog's cache key. Bump it when adding sources so an already-open app cannot keep
 * rendering a cached QF-only list forever. Its own module so the player can read the catalog
 * without loading every query.
 */
export const RECITERS_QUERY_KEY = ['reciters', 'catalog-v8'] as const;
