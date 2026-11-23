import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useChapters } from '../../api/queries';
import { haptics } from '../../haptics';
import { useBookmarks } from '../../state/bookmarks';
import { usePlayRange } from '../../state/playRange';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { Glass } from '../../ui/Glass';
import { Icon } from '../../ui/icons';
import { SegmentedControl } from '../../ui/native/SegmentedControl';
import { JuzList } from './JuzList';
import { PageJump, pageDeepLink } from './PageJump';
import { mushafEdition } from './mushafEditions';
import { useReaderSettings } from './readerSettings';
import { sheet } from './sheetStyles';
import { SurahList } from './SurahList';

const TABS = [
  { value: 'surah', label: 'Surah' },
  { value: 'juz', label: 'Juz' },
  { value: 'page', label: 'Page' },
] as const;
type Tab = (typeof TABS)[number]['value'];

/** Surah, juz or printed page, over the matching list; a row closes the sheet and moves the reader there. */
export function MapSheet() {
  const j = useJariya();
  const [tab, setTab] = useState<Tab>('surah');
  const open = usePlayRange((s) => s.chapter);
  const chapters = useChapters();
  const bookmarks = useBookmarks((s) => s.items);
  const script = useReaderSettings((s) => s.script);
  const removeBookmark = useBookmarks((s) => s.removeBookmark);
  const go = (path: string) => {
    void haptics.select();
    router.back();
    // Replace rather than push: the reader behind the sheet becomes the new surah, so Back still leaves.
    router.replace(path as never);
  };
  return (
    <ScrollView contentContainerStyle={sheet.body} stickyHeaderIndices={[0]}>
      <View>
        <SegmentedControl label="Map" hideLabel options={TABS} value={tab} onChange={setTab} />
      </View>
      {bookmarks.length > 0 && (
        <Glass testID="saved-bookmarks-section" style={[styles.bookmarksCard, { borderColor: j.glassEdge }]}>
          <View style={styles.bookmarksHeader}>
            <Icon name="bookmark" color={j.accent} size={15} />
            <Text style={[styles.bookmarksTitle, { color: j.muted }]}>Saved Bookmarks</Text>
          </View>
          {bookmarks.slice(0, 6).map((b, idx) => {
            const ch = chapters.data?.find((c) => c.id === b.chapter);
            const title = ch ? `${ch.nameSimple} · Ayah ${b.verse}` : `Ayah ${b.verseKey}`;
            const sub = b.pageNumber ? `Page ${b.pageNumber}` : `Surah ${b.chapter}`;
            const path = b.pageNumber
              ? `/reader/${b.chapter}?page=${b.pageNumber}&verse=${b.verse}`
              : `/reader/${b.chapter}?verse=${b.verse}`;
            return (
              <View
                key={b.verseKey}
                style={[
                  styles.bookmarkRow,
                  idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: j.outline },
                ]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Saved bookmark ${title}`}
                  onPress={() => go(path)}
                  style={styles.bookmarkMain}
                >
                  <Text style={[styles.bookmarkName, { color: j.ink }]}>{title}</Text>
                  <Text style={[styles.bookmarkSub, { color: j.muted }]}>{sub}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove bookmark ${b.verseKey}`}
                  onPress={() => {
                    void haptics.select();
                    removeBookmark(b.verseKey);
                  }}
                  hitSlop={8}
                  style={styles.removeBtn}
                >
                  <Icon name="close" color={j.muted} size={15} />
                </Pressable>
              </View>
            );
          })}
        </Glass>
      )}
      {tab === 'surah' ? <SurahList onOpen={go} selected={open} /> : null}
      {tab === 'juz' ? <JuzList onOpen={go} /> : null}
      {tab === 'page' ? (
        <PageJump
          edition={mushafEdition(script)}
          onGo={(page) => go(pageDeepLink(chapters.data, mushafEdition(script), page))}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  bookmarksCard: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 4,
  },
  bookmarksHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  bookmarksTitle: {
    fontFamily: font.uiSemiBold,
    fontSize: 12,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  bookmarkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    paddingVertical: 4,
  },
  bookmarkMain: {
    flex: 1,
    justifyContent: 'center',
  },
  bookmarkName: {
    fontFamily: font.uiSemiBold,
    fontSize: 14.5,
  },
  bookmarkSub: {
    fontFamily: font.ui,
    fontSize: 12,
    marginTop: 1,
  },
  removeBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
