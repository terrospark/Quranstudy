import { KEPT_AFTER_SIGN_OUT, sweepPersonalKeys } from '../signOutSweep';

/** A Web Storage stand-in with the same key()/length/removeItem shape. */
function fakeStorage(entries: Record<string, string>) {
  const map = new Map(Object.entries(entries));
  return {
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    removeItem: (k: string) => void map.delete(k),
    keys: () => [...map.keys()].sort(),
  };
}

// Every store the app writes to Web Storage (AsyncStorage on web is localStorage), plus the session.
const PERSONAL = [
  'sb-xiyyzmnbejnxqpilsufq-auth-token',
  'sb-xiyyzmnbejnxqpilsufq-auth-token-code-verifier',
  'jariya.query-cache',
  'jariya.outbox:user-a',
  'jariya.personal-owner',
  'jariya.personal-claimed',
  'jariya.learner',
  'jariya.child-device',
  'jariya.methods',
  'jariya.weekdayPlan',
  'jariya.onboarding.portion',
  'jariya.tafsir-reading',
  'jariya.welcome',
  'jariya.tips',
  'jariya.guest-nudges',
  'jariya.memorizeReciter',
  'jariya.bookmarks',
  'jariya.bookmarks:parent',
  'jariya.highlights',
  'jariya.mushaf-highlights',
  'jariya.ayah-notes',
  'jariya.readerPos',
  'jariya.reader',
  'jariya.playback',
  'jariya.session',
  'jariya.study',
  'jariya.celebrated',
  'jariya.known-by-hand',
  'jariya.reminders',
  'jariya.prayer',
  'jariya.reciter-favourites',
  'jariya.tafsir-prefs',
  'jariya.ayah-of-day',
  'jariya-recited-today',
  'jariya.web.keep-signed-in',
];

describe('sweepPersonalKeys (web Sign out)', () => {
  it('leaves only the non-personal allowlist and keys that are not Jariya’s', () => {
    const entries: Record<string, string> = { 'jariya.theme': 'dark', 'jariya.interfaceLanguage': 'ar', other: 'x' };
    for (const k of PERSONAL) entries[k] = '{}';
    const store = fakeStorage(entries);

    const removed = sweepPersonalKeys(store);

    expect(removed.sort()).toEqual([...PERSONAL].sort());
    expect(store.keys()).toEqual(['jariya.interfaceLanguage', 'jariya.theme', 'other']);
  });

  it('keeps nothing personal: the allowlist is the look and the language only', () => {
    expect([...KEPT_AFTER_SIGN_OUT].sort()).toEqual(['jariya.interfaceLanguage', 'jariya.theme']);
  });
});
