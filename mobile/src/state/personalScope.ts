/**
 * Bookmarks and highlights belong to one person, not to the phone.
 *
 * They are kept on the device only, and used to sit under one storage key that everyone on a
 * family phone shared: a child saw a parent's marks and could change them, and signing out
 * deleted the bookmarks outright. Each store now saves under `<key>:<owner>`, where the owner is
 * the active learner (or "guest" when nobody is signed in), and switching person loads that
 * person's own marks. Marks saved before this change go, once, to the first person to open the
 * app after it, which on almost every phone is the one who made them.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { StoreApi } from 'zustand';
import { useBookmarks } from './bookmarks';
import { useUserHighlights } from '../features/reader/userHighlights';
import { useMushafHighlights } from '../features/reader/mushafHighlights';

/** The owner when nobody is signed in. */
export const GUEST_OWNER = 'guest';

const OWNER_KEY = 'jariya.personal-owner';
const CLAIMED_KEY = 'jariya.personal-claimed';

interface PersistedStore {
  getInitialState: () => unknown;
  setState: StoreApi<unknown>['setState'];
  persist: {
    setOptions: (options: { name: string }) => void;
    getOptions: () => { name?: string };
    rehydrate: () => Promise<void>;
  };
}

const STORES: readonly { base: string; store: PersistedStore }[] = [
  { base: 'jariya.bookmarks', store: useBookmarks as unknown as PersistedStore },
  { base: 'jariya.highlights', store: useUserHighlights as unknown as PersistedStore },
  { base: 'jariya.mushaf-highlights', store: useMushafHighlights as unknown as PersistedStore },
];

let current: string | null = null;
let pending: Promise<void> = Promise.resolve();

/** Whose marks were showing last, so the next launch opens them before the account loads. */
export async function personalOwner(): Promise<string | null> {
  return AsyncStorage.getItem(OWNER_KEY);
}

/** Show `owner`'s bookmarks and highlights. Switches run one after another, in order. */
export function switchPersonalScope(owner: string): Promise<void> {
  pending = pending.then(() => moveTo(owner), () => moveTo(owner));
  return pending;
}

async function moveTo(owner: string): Promise<void> {
  if (owner === current) return;
  current = owner;
  const claimed = (await AsyncStorage.getItem(CLAIMED_KEY)) === '1';
  for (const { base, store } of STORES) {
    const key = `${base}:${owner}`;
    const own = await AsyncStorage.getItem(key);
    if (own === null && !claimed) {
      const legacy = await AsyncStorage.getItem(base);
      if (legacy !== null) {
        await AsyncStorage.setItem(key, legacy);
        await AsyncStorage.removeItem(base);
      }
    }
    store.persist.setOptions({ name: key });
    if ((await AsyncStorage.getItem(key)) !== null) {
      await store.persist.rehydrate();
    } else {
      // Nothing saved for this person yet: start empty, never with the previous person's marks.
      store.setState(store.getInitialState() as never, true);
    }
  }
  await AsyncStorage.multiSet([[CLAIMED_KEY, '1'], [OWNER_KEY, owner]]);
}

/**
 * At launch, before the account has loaded, open the marks of whoever used the app last, so they
 * do not flash empty. Does nothing once a person has been chosen.
 */
export function restorePersonalScope(): Promise<void> {
  pending = pending.then(async () => {
    if (current !== null) return;
    const last = await personalOwner();
    if (last) await moveTo(last);
  });
  return pending;
}

/** Tests only: forget which person is showing. */
export function resetPersonalScopeForTests(): void {
  current = null;
  pending = Promise.resolve();
  for (const { base, store } of STORES) store.persist.setOptions({ name: base });
}
