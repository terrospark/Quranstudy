/**
 * What a browser keeps after an explicit Sign out (web build; see confirmSignOut.web.ts).
 * A browser may be a shared or public computer, so everything personal goes: the session (`sb-*`),
 * every `jariya.*` store (saved answers including the account email, bookmarks, highlights, progress,
 * plans, the unsynced outbox) and the "keep me signed in" choice. Only the look and the interface
 * language stay, so the page does not change language under the next person.
 */
export const KEPT_AFTER_SIGN_OUT: ReadonlySet<string> = new Set(['jariya.theme', 'jariya.interfaceLanguage']);

/** A key Jariya or its Supabase client wrote. Anything else on the origin is not ours to touch. */
export const isJariyaKey = (key: string): boolean => key.startsWith('jariya') || key.startsWith('sb-');

type KeyStore = { readonly length: number; key(index: number): string | null; removeItem(key: string): void };

/** Removes every Jariya key not in KEPT_AFTER_SIGN_OUT. Returns the keys removed. */
export function sweepPersonalKeys(store: KeyStore): string[] {
  const doomed: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (k !== null && isJariyaKey(k) && !KEPT_AFTER_SIGN_OUT.has(k)) doomed.push(k);
  }
  for (const k of doomed) store.removeItem(k);
  return doomed;
}
