import { router } from '../../navigation/router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  isRootsUnavailable,
  useLemma,
  useWordGrammar,
  type LemmaParadigmForm,
  type RootOccurrence,
  type WordGrammar,
} from '../../api/roots';
import { copy } from '../../copy';
import { useIsGuest } from '../../state/auth';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ErrorCard } from '../../ui/ErrorCard';
import { Glass } from '../../ui/Glass';
import { Shimmer } from '../../ui/Shimmer';
import { sheet } from '../reader/sheetStyles';
import { RootAyahRow } from './RootAyahRow';
import { WordAyahRow } from './WordAyahRow';

/** The parsed grammar fields shown as compact chips below a word's gloss. */
export function WordGrammarLine({
  location,
  variant = 'legacy',
  quiet = false,
}: {
  location: string;
  variant?: 'legacy' | 'chips' | 'panel';
  /** In the word sheet a failure shows nothing here: the root row already says roots are unreachable. */
  quiet?: boolean;
}) {
  const j = useJariya();
  const { data, error, isPending, refetch } = useWordGrammar(location);
  if (error && (quiet || isRootsUnavailable(error))) return null;
  if (error) return <ErrorCard error={error} message={copy.errorWord} onRetry={() => void refetch()} />;
  if (isPending || !data) return <Shimmer width="100%" height={32} radius={16} />;

  if (variant === 'panel') {
    const chips = grammarChips(data);
    if (!data.line && chips.length === 0) return null;
    return (
      <Glass testID="word-grammar-card" style={styles.panel}>
        <Text accessibilityRole="header" style={[styles.panelTitle, { color: j.ink }]}>
          {copy.wordGrammarTitle}
        </Text>
        {chips.length > 0 ? (
          <View accessibilityLabel="Word grammar" style={styles.chips}>
            {chips.map((chip) => (
              <View key={chip} style={[styles.grammarChip, { backgroundColor: j.goldFaint }]}>
                <Text style={[styles.grammarText, { color: j.ink }]}>{chip}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {data.line ? <Text style={[sheet.rowText, { color: j.soft }]}>{data.line}</Text> : null}
      </Glass>
    );
  }

  if (variant === 'legacy')
    return data.line ? <Text style={[sheet.rowText, { color: j.soft }]}>{data.line}</Text> : null;

  const chips = grammarChips(data);
  if (chips.length === 0) return null;

  return (
    <View accessibilityLabel="Word grammar" style={styles.chips}>
      {chips.map((chip) => (
        <View key={chip} style={[styles.grammarChip, { backgroundColor: j.goldFaint }]}>
          <Text style={[styles.grammarText, { color: j.ink }]}>{chip}</Text>
        </View>
      ))}
    </View>
  );
}

const NAHW_CASE: Record<string, string> = {
  nominative: 'Rafʿ (Nominative)',
  accusative: 'Naṣb (Accusative)',
  genitive: 'Jarr (Genitive)',
};

const NAHW_STATE: Record<string, string> = {
  definite: 'Maʿrifah (Definite)',
  indefinite: 'Nakirah (Indefinite)',
  construct: 'Muḍāf (Construct)',
};

function grammarChips(grammar: WordGrammar): string[] {
  const title = (value: string | null) =>
    value ? value.charAt(0).toLocaleUpperCase() + value.slice(1) : '';
  const chips = [
    title(grammar.pos),
    grammar.verbForm ? `Form ${grammar.verbForm}` : '',
    title(grammar.aspect),
    title(grammar.person),
    title(grammar.gender),
    title(grammar.number),
    title(grammar.mood),
    title(grammar.voice),
    grammar.case ? (NAHW_CASE[grammar.case] ?? title(grammar.case)) : '',
    grammar.state ? (NAHW_STATE[grammar.state] ?? title(grammar.state)) : '',
    title(grammar.participle),
    grammar.verbalNoun ? copy.grammarVerbalNoun : '',
    ...(grammar.prefixes ?? []).map((prefix) => `${copy.grammarPrefix} · ${prefix}`),
    ...(grammar.suffixes ?? []).map((suffix) => `${copy.grammarSuffix} · ${suffix}`),
  ];
  return [...new Set(chips.filter(Boolean))];
}

/** Other uses of the same lemma and, for verbs, the attested Quranic paradigm. */
export function WordLemmaSection({
  location,
  variant = 'legacy',
  quiet = false,
}: {
  location: string;
  variant?: 'legacy' | 'cards';
  /** In the word sheet a failure shows nothing here: the root row already says roots are unreachable. */
  quiet?: boolean;
}) {
  const j = useJariya();
  // The study list needs an account; a guest who pushed it would be sent to the app's first screen.
  const guest = useIsGuest();
  const grammarQuery = useWordGrammar(location);
  const { data, error, isPending, refetch } = useLemma(grammarQuery.data?.lemma ?? '');
  const [selected, setSelected] = useState<{ label: string; occurrences: RootOccurrence[] } | null>(null);
  const [visibleCount, setVisibleCount] = useState(INITIAL_OCCURRENCES);
  const groupedOccurrences = useMemo(() => groupOccurrences(data?.occurrences ?? []), [data?.occurrences]);
  const shownOccurrences = groupedOccurrences.slice(0, visibleCount);

  if (quiet && (grammarQuery.error || error)) return null;
  if (grammarQuery.error && isRootsUnavailable(grammarQuery.error)) return null;
  if (grammarQuery.error)
    return <ErrorCard error={grammarQuery.error} message={copy.errorWord} onRetry={() => void grammarQuery.refetch()} />;
  if (!grammarQuery.data?.lemma) return null;
  if (error && isRootsUnavailable(error)) return null;
  if (error) return <ErrorCard error={error} message={copy.errorWord} onRetry={() => void refetch()} />;
  if (isPending || !data) return <Shimmer width="100%" height={48} radius={12} />;

  const paradigm = grammarQuery.data.pos === 'verb' ? (data.paradigm ?? []) : [];
  if (groupedOccurrences.length === 0 && paradigm.length === 0) return null;

  return (
    <View testID={variant === 'cards' ? 'word-lemma-section' : undefined} style={styles.section}>
      {groupedOccurrences.length > 0 ? (
        <View style={styles.section}>
          <Text
            accessibilityRole="header"
            style={[variant === 'cards' ? styles.panelTitle : sheet.label, { color: variant === 'cards' ? j.ink : j.muted }]}
          >
            {copy.lemmaSameWord}
          </Text>
          <Text style={[sheet.rowText, { color: j.soft }]}>
            {copy.lemmaOccurrences(data.count)}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.seeAllOccurrencesLabel(data.count)}
            onPress={() =>
              guest
                ? router.push('/sign-in')
                : router.push(`/words/study?lemma=${encodeURIComponent(grammarQuery.data?.lemma ?? '')}`)
            }
            style={styles.seeAllLink}
          >
            <Text style={[styles.seeAllText, { color: j.accent }]}>
              {copy.seeAllOccurrences(data.count)}
            </Text>
          </Pressable>
          {variant === 'cards'
            ? shownOccurrences.map((ayah) => (
                <WordAyahRow
                  key={ayah.verseKey}
                  verseKey={ayah.verseKey}
                  locations={ayah.locations}
                  accessibilityLabel={wordAyahLabel(ayah.verseKey, ayah.locations)}
                />
              ))
            : data.occurrences.map((occurrence) => (
                <RootAyahRow
                  key={occurrence.location}
                  verseKey={occurrence.verseKey}
                  location={occurrence.location}
                  accessibilityLabel={`Ayah ${occurrence.verseKey} · word ${occurrence.location.split(':')[2]}`}
                />
              ))}
          {variant === 'cards' && groupedOccurrences.length > 5 ? (
            <View style={styles.pagination}>
              {visibleCount < groupedOccurrences.length ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={visibleCount === 5 ? `Show all ${data.count}` : `Show more occurrences`}
                  onPress={() =>
                    setVisibleCount((count) => Math.min(groupedOccurrences.length, count + 10))
                  }
                  style={styles.pageButton}
                >
                  <Text style={[styles.seeAllText, { color: j.accent }]}>
                    {visibleCount === 5 ? `Show all ${data.count}` : 'Show more'}
                  </Text>
                </Pressable>
              ) : null}
              {visibleCount > 5 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Show less"
                  onPress={() => setVisibleCount(5)}
                  style={styles.pageButton}
                >
                  <Text style={[styles.seeAllText, { color: j.accent }]}>Show less</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}
      {paradigm.length > 0 ? (
        <VerbParadigm forms={paradigm} selected={selected} onSelect={setSelected} variant={variant} />
      ) : null}
    </View>
  );
}

function groupOccurrences(occurrences: RootOccurrence[]) {
  const groups = new Map<string, Set<string>>();
  for (const occurrence of occurrences) {
    const locations = groups.get(occurrence.verseKey) ?? new Set<string>();
    locations.add(occurrence.location);
    groups.set(occurrence.verseKey, locations);
  }
  return [...groups.entries()].map(([verseKey, locations]) => ({
    verseKey,
    locations: [...locations],
  }));
}

function wordAyahLabel(verseKey: string, locations: string[]) {
  const positions = locations.map((location) => location.split(':')[2]).filter(Boolean);
  return `Ayah ${verseKey} · word${positions.length === 1 ? '' : 's'} ${positions.join(', ')}`;
}

function VerbParadigm({
  forms,
  selected,
  onSelect,
  variant,
}: {
  forms: LemmaParadigmForm[];
  selected: { label: string; occurrences: RootOccurrence[] } | null;
  onSelect: (value: { label: string; occurrences: RootOccurrence[] } | null) => void;
  variant: 'legacy' | 'cards';
}) {
  const j = useJariya();
  const rows = useMemo(() => {
    const keys = new Map<string, { person: string; gender: string | null; number: string | null }>();
    for (const form of forms) {
      const key = [form.person, form.gender ?? '', form.number ?? ''].join('|');
      keys.set(key, { person: form.person, gender: form.gender, number: form.number });
    }
    const personOrder = (person: string) => (person.startsWith('1') ? 1 : person.startsWith('2') ? 2 : 3);
    return [...keys.values()].sort(
      (a, b) =>
        personOrder(a.person) - personOrder(b.person) ||
        (a.gender ?? '').localeCompare(b.gender ?? '') ||
        (a.number ?? '').localeCompare(b.number ?? ''),
    );
  }, [forms]);
  const aspects = ['perfect', 'imperfect', 'imperative'] as const;

  return (
    <View style={styles.section}>
      <Text
        accessibilityRole="header"
        style={[variant === 'cards' ? styles.panelTitle : sheet.label, { color: variant === 'cards' ? j.ink : j.muted }]}
      >
        {copy.grammarVerbParadigm}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View>
          <View style={styles.tableRow}>
            <Text style={[styles.person, styles.columnLabel, { color: j.muted }]}>{copy.grammarPerson}</Text>
            {aspects.map((aspect) => (
              <Text key={aspect} style={[styles.headerCell, { color: j.muted }]}>
                {aspect}
              </Text>
            ))}
          </View>
          {rows.map((row) => {
            const rowKey = [row.person, row.gender ?? '', row.number ?? ''].join('|');
            const rowLabel = [row.person, row.gender, row.number].filter(Boolean).join(' ');
            return (
              <View key={rowKey} style={styles.tableRow}>
                <Text style={[styles.person, { color: j.ink }]}>{rowLabel}</Text>
                {aspects.map((aspect) => {
                  const matches = forms.filter(
                    (form) =>
                      form.aspect === aspect &&
                      form.person === row.person &&
                      form.gender === row.gender &&
                      form.number === row.number,
                  );
                  const occurrences = matches.flatMap((form) => form.occurrences);
                  const count = matches.reduce((total, form) => total + form.count, 0);
                  if (count === 0) return <View key={aspect} style={styles.cell} />;
                  const voices = [...new Set(matches.map((form) => form.voice).filter(Boolean))];
                  const label = `${rowLabel}, ${aspect}${voices.length ? `, ${voices.join(' and ')}` : ''}, ${count} occurrence${count === 1 ? '' : 's'}`;
                  return (
                    <Pressable
                      key={aspect}
                      accessibilityRole="button"
                      accessibilityLabel={label}
                      onPress={() => onSelect(selected?.label === label ? null : { label, occurrences })}
                      style={[styles.cell, styles.filledCell, { backgroundColor: j.buttonFill }]}
                    >
                      <Text style={[styles.cellCount, { color: j.buttonInk }]}>{count}</Text>
                      {voices.length > 0 ? (
                        <Text style={[styles.cellVoice, { color: j.buttonInk }]}>
                          {voices.map((voice) => (voice === 'active' ? 'act' : 'pass')).join('/')}
                        </Text>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            );
          })}
        </View>
      </ScrollView>
      {selected ? (
        <View style={styles.selected}>
          <Text style={[sheet.rowText, { color: j.ink }]}>{selected.label}</Text>
          {variant === 'cards'
            ? groupOccurrences(selected.occurrences).map((ayah) => (
                <WordAyahRow
                  key={ayah.verseKey}
                  verseKey={ayah.verseKey}
                  locations={ayah.locations}
                  accessibilityLabel={wordAyahLabel(ayah.verseKey, ayah.locations)}
                />
              ))
            : selected.occurrences.map((occurrence) => (
                <RootAyahRow
                  key={occurrence.location}
                  verseKey={occurrence.verseKey}
                  location={occurrence.location}
                  accessibilityLabel={`Ayah ${occurrence.verseKey} · word ${occurrence.location.split(':')[2]}`}
                />
              ))}
        </View>
      ) : null}
    </View>
  );
}

const INITIAL_OCCURRENCES = 5;

const styles = StyleSheet.create({
  panel: { padding: 16, borderRadius: 20, gap: 8 },
  panelTitle: { fontFamily: 'Fraunces-SemiBold', fontSize: 18 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  grammarChip: { minHeight: 36, justifyContent: 'center', borderRadius: 18, paddingHorizontal: 12, paddingVertical: 6 },
  grammarText: { fontFamily: 'Inter-Medium', fontSize: 14, lineHeight: 20 },
  section: { gap: 8 },
  seeAllLink: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  seeAllText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  pagination: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pageButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  tableRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  person: { minWidth: 124, maxWidth: 124, fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 16 },
  columnLabel: { fontSize: 13 },
  headerCell: {
    width: 72,
    minHeight: 44,
    textAlign: 'center',
    textAlignVertical: 'center',
    textTransform: 'capitalize',
    fontFamily: 'Inter-Medium',
    fontSize: 12,
  },
  cell: { width: 72, minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 8 },
  filledCell: { marginVertical: 2 },
  cellCount: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
  cellVoice: { fontFamily: 'Inter-Regular', fontSize: 10 },
  selected: { gap: 4, marginTop: 4 },
});
