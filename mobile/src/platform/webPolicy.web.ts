/**
 * The browser build's policy (the native copy is webPolicy.ts).
 * - Features that need the phone itself are not offered; their routes show the "use the app" card.
 * - The Supabase session is kept in sessionStorage (ends with the tab) unless the person ticked
 *   "Keep me signed in on this device" at sign-in, which keeps it in localStorage.
 */
import type { NativeFeature, SessionMode } from './webPolicy';

export type { NativeFeature, SessionMode } from './webPolicy';

export const isWeb = true;

const NOT_ON_WEB: ReadonlySet<NativeFeature> = new Set<NativeFeature>([
  'childSignIn',
  'quranLock',
  'recite',
  'offlineMushaf',
  'reminders',
]);

export function notOnThisPlatform(feature: NativeFeature): boolean {
  return NOT_ON_WEB.has(feature);
}

/** Set only while "Keep me signed in on this device" is on. Removed by Sign out. */
export const KEEP_SIGNED_IN_KEY = 'jariya.web.keep-signed-in';

function local(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null; // storage blocked (private mode settings, sandboxed frame)
  }
}

export function sessionMode(): SessionMode {
  return local()?.getItem(KEEP_SIGNED_IN_KEY) === '1' ? 'device' : 'tab';
}

const isAuthKey = (key: string) => key.startsWith('sb-');

/**
 * Records the choice and moves any saved session to the matching store, so a session is never kept
 * in both. Call it before signing in, so auth-js writes the new session to the right place.
 */
export function setSessionMode(mode: SessionMode): void {
  const ls = local();
  if (!ls) return;
  let ss: Storage | null = null;
  try {
    ss = sessionStorage;
  } catch {
    ss = null;
  }
  if (mode === 'device') ls.setItem(KEEP_SIGNED_IN_KEY, '1');
  else ls.removeItem(KEEP_SIGNED_IN_KEY);
  if (!ss) return;
  const [from, to] = mode === 'device' ? [ss, ls] : [ls, ss];
  const keys: string[] = [];
  for (let i = 0; i < from.length; i++) {
    const k = from.key(i);
    if (k && isAuthKey(k)) keys.push(k);
  }
  for (const k of keys) {
    const v = from.getItem(k);
    if (v !== null) to.setItem(k, v);
    from.removeItem(k);
  }
}
