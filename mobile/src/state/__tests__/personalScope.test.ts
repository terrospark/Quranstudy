import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useBookmarks } from '../bookmarks';
import { useUserHighlights } from '../../features/reader/userHighlights';
import { useMushafHighlights } from '../../features/reader/mushafHighlights';
import { personalOwner, resetPersonalScopeForTests, restorePersonalScope, switchPersonalScope } from '../personalScope';
import { resetSignedOutState } from '../reset';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const saved = async (key: string) => {
  const raw = await AsyncStorage.getItem(key);
  return raw ? (JSON.parse(raw) as { state: Record<string, unknown> }).state : null;
};

describe('bookmarks and highlights belong to one person', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    resetPersonalScopeForTests();
    useBookmarks.setState(useBookmarks.getInitialState(), true);
    useUserHighlights.setState(useUserHighlights.getInitialState(), true);
    useMushafHighlights.setState(useMushafHighlights.getInitialState(), true);
  });

  it("does not show a parent's marks to a child on the same phone", async () => {
    await switchPersonalScope('parent');
    useBookmarks.getState().toggleBookmark(2, 255);
    useUserHighlights.getState().toggleAyah('2:255');
    useMushafHighlights.getState().paint(['1:1:1']);

    await switchPersonalScope('child');
    expect(useBookmarks.getState().items).toEqual([]);
    expect(useUserHighlights.getState().ayahs).toEqual([]);
    expect(Object.keys(useMushafHighlights.getState().words)).toEqual([]);

    useBookmarks.getState().toggleBookmark(1, 1);
    await switchPersonalScope('parent');
    expect(useBookmarks.getState().items.map((b) => b.verseKey)).toEqual(['2:255']);
    expect(useUserHighlights.getState().ayahs).toEqual(['2:255']);
    expect(Object.keys(useMushafHighlights.getState().words)).toEqual(['1:1:1']);

    await switchPersonalScope('child');
    expect(useBookmarks.getState().items.map((b) => b.verseKey)).toEqual(['1:1']);
  });

  it('keeps a person’s bookmarks through sign-out instead of deleting them', async () => {
    await switchPersonalScope('parent');
    useBookmarks.getState().toggleBookmark(2, 255);
    await switchPersonalScope('guest');
    expect(useBookmarks.getState().items).toEqual([]);
    await switchPersonalScope('parent');
    expect(useBookmarks.getState().items.map((b) => b.verseKey)).toEqual(['2:255']);
  });

  it('gives marks saved before this update to the first person who opens the app', async () => {
    await AsyncStorage.setItem('jariya.bookmarks', JSON.stringify({
      state: { items: [{ verseKey: '3:7', chapter: 3, verse: 7, createdAt: 1 }], memos: {}, memoDetails: {} },
      version: 0,
    }));
    await useBookmarks.persist.rehydrate();

    await switchPersonalScope('parent');
    expect(useBookmarks.getState().items.map((b) => b.verseKey)).toEqual(['3:7']);
    expect((await saved('jariya.bookmarks:parent'))?.items).toHaveLength(1);
    expect(await AsyncStorage.getItem('jariya.bookmarks')).toBeNull();

    await switchPersonalScope('child');
    expect(useBookmarks.getState().items).toEqual([]);
  });

  it('remembers whose marks were showing, for the next launch', async () => {
    await switchPersonalScope('parent');
    expect(await personalOwner()).toBe('parent');
  });

  it('opens the last person\'s marks at launch, before the account loads', async () => {
    await switchPersonalScope('parent');
    useBookmarks.getState().toggleBookmark(2, 255);
    // A fresh launch: nothing chosen yet, and the store shows nothing.
    resetPersonalScopeForTests();
    useBookmarks.setState(useBookmarks.getInitialState(), true);

    await restorePersonalScope();
    expect(useBookmarks.getState().items.map((b) => b.verseKey)).toEqual(['2:255']);
  });

  it('keeps bookmarks for the person who signs out, and shows the guest none of them', async () => {
    await switchPersonalScope('parent');
    useBookmarks.getState().toggleBookmark(2, 255);

    resetSignedOutState();
    await switchPersonalScope('guest');
    expect(useBookmarks.getState().items).toEqual([]);

    await switchPersonalScope('parent');
    expect(useBookmarks.getState().items.map((b) => b.verseKey)).toEqual(['2:255']);
  });
});
