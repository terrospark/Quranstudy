/**
 * Shared request-id generator for idempotent writes and the offline outbox.
 * Hermes has no crypto.randomUUID on older runtimes, so a UUID-v4-shaped
 * Math.random fallback is kept. Lives here (not in a feature file) so the sync
 * layer and feature hooks can both use it without a circular dependency.
 */
export function createRequestId(): string {
  const cryptoApi = globalThis.crypto as Crypto | undefined;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
}
