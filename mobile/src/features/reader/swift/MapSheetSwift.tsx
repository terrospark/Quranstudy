import { router } from 'expo-router';
import { useState } from 'react';
import { Divider, HStack, LazyVStack, Picker, Spacer, Text, TextField, VStack } from '@expo/ui/swift-ui';
import { accessibilityAddTraits, foregroundStyle, frame, pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';
import { useChapters, useJuzs } from '../../../api/queries';
import { haptics } from '../../../haptics';
import { usePlayRange } from '../../../state/playRange';
import { useJariya } from '../../../theme/theme';
import { copy } from '../../../copy';
import { SwiftError, SwiftLoading, SwiftSheet, swiftFont, tappable } from '../../../ui/swift';
import { juzStart } from '../JuzList';
import { pageDeepLink } from '../PageJump';
import { mushafEdition } from '../mushafEditions';
import { useReaderSettings } from '../readerSettings';

const TABS = [
  { value: 'surah', label: 'Surah' },
  { value: 'juz', label: 'Juz' },
  { value: 'page', label: 'Page' },
] as const;
type Tab = (typeof TABS)[number]['value'];

/** Closes the sheet and moves the reader behind it to `path` (replace, so Back still leaves). */
function go(path: string) {
  void haptics.select();
  router.back();
  router.replace(path as never);
}

function Row({ label, title, subtitle, selected, onPress }: { label: string; title: string; subtitle?: string; selected?: boolean; onPress: () => void }) {
  const j = useJariya();
  return (
    <VStack alignment="leading" spacing={0}>
      <HStack
        spacing={12}
        alignment="center"
        modifiers={[frame({ minHeight: 56 }), ...tappable(label, onPress), ...(selected ? [accessibilityAddTraits(['isSelected'])] : [])]}
      >
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[swiftFont(selected ? 'uiSemiBold' : 'ui', 16), foregroundStyle(selected ? j.accent : j.ink)]}>{title}</Text>
          {subtitle ? <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>{subtitle}</Text> : null}
        </VStack>
        <Spacer />
      </HStack>
      <Divider />
    </VStack>
  );
}

/** Surah, juz or printed page, in SwiftUI; a row moves the reader there. */
export function MapSheetSwift() {
  const [tab, setTab] = useState<Tab>('surah');
  const [pageText, setPageText] = useState('');
  const j = useJariya();
  const open = usePlayRange((s) => s.chapter);
  const chapters = useChapters();
  const juzs = useJuzs();
  const source = tab === 'surah' ? chapters : juzs;
  const edition = mushafEdition(useReaderSettings((s) => s.script));
  const page = Number(pageText);
  const pageValid = Number.isInteger(page) && page >= 1 && page <= edition.pageCount;
  const openPage = () => {
    if (pageValid) go(pageDeepLink(chapters.data, edition, page));
  };

  return (
    <SwiftSheet testID="map-sheet-swift">
      <Picker label="Surah, Juz or Page" selection={tab} onSelectionChange={(v) => setTab(v as Tab)} modifiers={[pickerStyle('segmented')]}>
        {TABS.map((t) => (
          <Text key={t.value} modifiers={[tag(t.value), swiftFont('uiMedium', 15)]}>
            {t.label}
          </Text>
        ))}
      </Picker>
      {tab === 'page' ? (
        <VStack alignment="leading" spacing={12}>
          <TextField
            placeholder={`Page 1–${edition.pageCount}`}
            maxLength={3}
            onTextChange={(text) => setPageText(text.replace(/\D/g, ''))}
          />
          <HStack
            spacing={8}
            modifiers={[frame({ minHeight: 44 }), ...tappable('Go to page', openPage)]}
          >
            <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(pageValid ? j.accent : j.muted)]}>Go to page</Text>
          </HStack>
        </VStack>
      ) : source.error ? (
        <SwiftError error={source.error} message={tab === 'surah' ? copy.errorSurah : copy.errorJuz} onRetry={() => void source.refetch()} />
      ) : !source.data ? (
        <SwiftLoading label="Loading" />
      ) : tab === 'surah' ? (
        <LazyVStack alignment="leading" spacing={0}>
          <LazyVStack.ForEach data={chapters.data ?? []} keyExtractor={(c) => String(c.id)}>
            {({ item: c }) => (
              <Row
                label={`${c.id}. ${c.nameSimple}, ${c.translatedName}, ${c.versesCount} ayahs`}
                title={`${c.id}. ${c.nameSimple}`}
                subtitle={`${c.translatedName} · ${c.versesCount} ayahs`}
                selected={c.id === open}
                onPress={() => go(`/reader/${c.id}`)}
              />
            )}
          </LazyVStack.ForEach>
        </LazyVStack>
      ) : (
        <LazyVStack alignment="leading" spacing={0}>
          <LazyVStack.ForEach data={juzs.data ?? []} keyExtractor={(z) => String(z.number)}>
            {({ item: z }) => {
              const s = juzStart(z);
              const starts = s ? `starts at ${s.chapter}:${s.verse}` : undefined;
              return (
                <Row
                  label={starts ? `Juz ${z.number}, ${starts}` : `Juz ${z.number}`}
                  title={`Juz ${z.number}`}
                  subtitle={s ? `Starts at ${s.chapter}:${s.verse}` : undefined}
                  onPress={() => s && go(`/reader/${s.chapter}?verse=${s.verse}`)}
                />
              );
            }}
          </LazyVStack.ForEach>
        </LazyVStack>
      )}
    </SwiftSheet>
  );
}
