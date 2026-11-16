import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import {
  isRootsUnavailable,
  useLemma,
  useWordGrammar,
  type LemmaParadigmForm,
  type RootOccurrence,
} from "../../api/roots";
import { copy } from "../../copy";
import { useJariya } from "../../theme/theme";
import { ErrorCard } from "../../ui/ErrorCard";
import { Shimmer } from "../../ui/Shimmer";
import { sheet } from "../reader/sheetStyles";

/** The parsed English grammar line immediately below the word's gloss. */
export function WordGrammarLine({ location }: { location: string }) {
  const j = useJariya();
  const { data, error, isPending, refetch } = useWordGrammar(location);
  if (error && isRootsUnavailable(error)) return null;
  if (error) return <ErrorCard error={error} message={copy.errorWord} onRetry={() => void refetch()} />;
  if (isPending || !data)
    return <Shimmer width="100%" height={28} radius={8} />;
  return data.line ? (
    <Text style={[sheet.rowText, styles.grammar, { color: j.muted }]}>
      {data.line}
    </Text>
  ) : null;
}

/** Other uses of the same lemma and, for verbs, the attested Quranic paradigm. */
export function WordLemmaSection({ location }: { location: string }) {
  const j = useJariya();
  const grammarQuery = useWordGrammar(location);
  const { data, error, isPending, refetch } = useLemma(
    grammarQuery.data?.lemma ?? "",
  );
  const [selected, setSelected] = useState<{
    label: string;
    occurrences: RootOccurrence[];
  } | null>(null);
  const otherOccurrences = (data?.occurrences ?? []).filter(
    (o) => o.location !== location,
  );

  if (grammarQuery.error && isRootsUnavailable(grammarQuery.error)) return null;
  if (grammarQuery.error)
    return (
      <ErrorCard
        error={grammarQuery.error}
        message={copy.errorWord}
        onRetry={() => void grammarQuery.refetch()}
      />
    );
  if (!grammarQuery.data?.lemma) return null;
  if (error && isRootsUnavailable(error)) return null;
  if (error) return <ErrorCard error={error} message={copy.errorWord} onRetry={() => void refetch()} />;
  if (isPending || !data)
    return <Shimmer width="100%" height={48} radius={12} />;

  const paradigm =
    grammarQuery.data.pos === "verb" ? (data.paradigm ?? []) : [];
  if (otherOccurrences.length === 0 && paradigm.length === 0) return null;

  return (
    <View style={styles.section}>
      {otherOccurrences.length > 0 && (
        <View style={styles.section}>
          <Text
            accessibilityRole="header"
            style={[sheet.label, { color: j.muted }]}
          >
            Same word (lemma)
          </Text>
          <Text style={[sheet.rowText, { color: j.soft }]}>
            {data.count} occurrence{data.count === 1 ? "" : "s"}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.seeAllOccurrencesLabel(data.count)}
            onPress={() =>
              router.push(`/words/study?lemma=${encodeURIComponent(grammarQuery.data?.lemma ?? "")}`)
            }
            style={styles.seeAllLink}
          >
            <Text style={[styles.seeAllText, { color: j.accent }]}>
              {copy.seeAllOccurrences(data.count)}
            </Text>
          </Pressable>
          {otherOccurrences.map((occurrence) => (
            <OccurrenceButton
              key={occurrence.location}
              occurrence={occurrence}
              label={`Ayah ${occurrence.verseKey} · word ${occurrence.location.split(":")[2]}`}
            />
          ))}
        </View>
      )}
      {paradigm.length > 0 && (
        <VerbParadigm
          forms={paradigm}
          selected={selected}
          onSelect={setSelected}
        />
      )}
    </View>
  );
}

function VerbParadigm({
  forms,
  selected,
  onSelect,
}: {
  forms: LemmaParadigmForm[];
  selected: { label: string; occurrences: RootOccurrence[] } | null;
  onSelect: (
    value: { label: string; occurrences: RootOccurrence[] } | null,
  ) => void;
}) {
  const j = useJariya();
  const rows = useMemo(() => {
    const keys = new Map<
      string,
      { person: string; gender: string | null; number: string | null }
    >();
    for (const form of forms) {
      const key = [form.person, form.gender ?? "", form.number ?? ""].join("|");
      keys.set(key, {
        person: form.person,
        gender: form.gender,
        number: form.number,
      });
    }
    const personOrder = (person: string) =>
      person.startsWith("1") ? 1 : person.startsWith("2") ? 2 : 3;
    return [...keys.values()].sort(
      (a, b) =>
        personOrder(a.person) - personOrder(b.person) ||
        (a.gender ?? "").localeCompare(b.gender ?? "") ||
        (a.number ?? "").localeCompare(b.number ?? ""),
    );
  }, [forms]);
  const aspects = ["perfect", "imperfect", "imperative"] as const;

  return (
    <View style={styles.section}>
      <Text
        accessibilityRole="header"
        style={[sheet.label, { color: j.muted }]}
      >
        Verb paradigm
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View>
          <View style={styles.tableRow}>
            <Text
              style={[styles.person, styles.columnLabel, { color: j.muted }]}
            >
              Person
            </Text>
            {aspects.map((aspect) => (
              <Text
                key={aspect}
                style={[styles.headerCell, { color: j.muted }]}
              >
                {aspect}
              </Text>
            ))}
          </View>
          {rows.map((row) => {
            const rowKey = [
              row.person,
              row.gender ?? "",
              row.number ?? "",
            ].join("|");
            const rowLabel = [row.person, row.gender, row.number]
              .filter(Boolean)
              .join(" ");
            return (
              <View key={rowKey} style={styles.tableRow}>
                <Text style={[styles.person, { color: j.ink }]}>
                  {rowLabel}
                </Text>
                {aspects.map((aspect) => {
                  const matches = forms.filter(
                    (form) =>
                      form.aspect === aspect &&
                      form.person === row.person &&
                      form.gender === row.gender &&
                      form.number === row.number,
                  );
                  const occurrences = matches.flatMap(
                    (form) => form.occurrences,
                  );
                  const count = matches.reduce(
                    (total, form) => total + form.count,
                    0,
                  );
                  if (count === 0)
                    return <View key={aspect} style={styles.cell} />;
                  const voices = [
                    ...new Set(
                      matches.map((form) => form.voice).filter(Boolean),
                    ),
                  ];
                  const label = `${rowLabel}, ${aspect}${voices.length ? `, ${voices.join(" and ")}` : ""}, ${count} occurrence${count === 1 ? "" : "s"}`;
                  return (
                    <Pressable
                      key={aspect}
                      accessibilityRole="button"
                      accessibilityLabel={label}
                      onPress={() =>
                        onSelect(
                          selected?.label === label
                            ? null
                            : { label, occurrences },
                        )
                      }
                      style={[
                        styles.cell,
                        styles.filledCell,
                        { backgroundColor: j.buttonFill },
                      ]}
                    >
                      <Text style={[styles.cellCount, { color: j.buttonInk }]}>
                        {count}
                      </Text>
                      {voices.length > 0 && (
                        <Text
                          style={[styles.cellVoice, { color: j.buttonInk }]}
                        >
                          {voices
                            .map((voice) =>
                              voice === "active" ? "act" : "pass",
                            )
                            .join("/")}
                        </Text>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            );
          })}
        </View>
      </ScrollView>
      {selected && (
        <View style={styles.selected}>
          <Text style={[sheet.rowText, { color: j.ink }]}>
            {selected.label}
          </Text>
          {selected.occurrences.map((occurrence) => (
            <OccurrenceButton
              key={occurrence.location}
              occurrence={occurrence}
              label={`Ayah ${occurrence.verseKey} · word ${occurrence.location.split(":")[2]}`}
            />
          ))}
        </View>
      )}
    </View>
  );
}

function OccurrenceButton({
  occurrence,
  label,
}: {
  occurrence: RootOccurrence;
  label: string;
}) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        const [chapter, verse] = occurrence.verseKey.split(":");
        router.push(`/reader/${chapter}?verse=${verse}`);
      }}
      style={[styles.occurrence, { borderColor: j.outline }]}
    >
      <Text style={[sheet.rowText, { color: j.ink }]}>{label}</Text>
      <Text style={[styles.chevron, { color: j.accent }]}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  grammar: { fontSize: 14, lineHeight: 20 },
  occurrence: {
    minHeight: 44,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 4,
  },
  seeAllLink: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  seeAllText: { fontFamily: "Inter-SemiBold", fontSize: 16 },
  chevron: { fontFamily: "Inter-SemiBold", fontSize: 22 },
  tableRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  person: {
    minWidth: 124,
    maxWidth: 124,
    fontFamily: "Inter-Regular",
    fontSize: 12,
    lineHeight: 16,
  },
  columnLabel: { fontSize: 13 },
  headerCell: {
    width: 72,
    minHeight: 44,
    textAlign: "center",
    textAlignVertical: "center",
    textTransform: "capitalize",
    fontFamily: "Inter-Medium",
    fontSize: 12,
  },
  cell: {
    width: 72,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 8,
  },
  filledCell: { marginVertical: 2 },
  cellCount: { fontFamily: "Inter-SemiBold", fontSize: 14 },
  cellVoice: { fontFamily: "Inter-Regular", fontSize: 10 },
  selected: { gap: 4, marginTop: 4 },
});
