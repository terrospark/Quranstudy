import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useActiveLearnerId, useMe } from '../../api/queries';
import { useWordGrammar, useWordRoot } from '../../api/roots';
import { useAyahSyntax, useHausaCognate, useQueueWordToFrontier } from '../../api/teacher';
import { useKnownWords, useStartWord, useVocabWord } from '../../api/vocab';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { useLanguageCode } from '../../i18n/store';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { useReaderSettings } from './readerSettings';
import { arabicFace, wordText } from './script';
import { nastaliqText } from './MushafLines';
import { parseTajweed, tajweedColour, TAJWEED_RULES, type TajweedRule } from './tajweed';
import { ErrorCard } from '../../ui/ErrorCard';
import { Shimmer } from '../../ui/Shimmer';
import { Icon } from '../../ui/icons';
import { Glass } from '../../ui/Glass';
import { WordRootSection } from '../roots/WordRootSection';
import { WordGrammarLine, WordLemmaSection } from '../roots/WordGrammarSection';
import { BalaghahContrastCard, HausaCognateChip } from '../teacher/BalaghahAndCognate';
import { UstadhSheet } from '../teacher/UstadhSheet';
import { sheet } from './sheetStyles';
import { useVerse } from './useVerse';
import { useUserHighlights } from './userHighlights';
import { useMushafHighlights } from './mushafHighlights';
import { inMvp } from '../mvp';
import { useKnownByHand } from './knownByHand';

/** Adds the tapped word to practice (never resets a word already being learned). */
function AddToPractice({ loc }: { loc: string }) {
  const j = useJariya();
  const lemma = useWordGrammar(loc).data?.lemma ?? '';
  const learnerId = useActiveLearnerId();
  const saved = useVocabWord(learnerId, lemma);
  const start = useStartWord(learnerId);
  const queueFrontier = useQueueWordToFrontier(learnerId);
  if (!lemma || !learnerId || !saved.data) return null;
  const inPractice = saved.data.state !== 'new' || start.isSuccess || queueFrontier.isSuccess;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={inPractice ? copy.teacherAddedToFrontier : copy.teacherAddToFrontier}
      accessibilityState={{ disabled: inPractice || start.isPending || queueFrontier.isPending }}
      disabled={inPractice || start.isPending || queueFrontier.isPending}
      onPress={() => {
        start.mutate({ lemma, example: loc });
        queueFrontier.mutate({ lemma, sourceLocation: loc });
      }}
      style={[
        sheet.button,
        { alignSelf: 'flex-start' },
        inPractice
          ? { borderWidth: 1.5, borderColor: j.outline }
          : { backgroundColor: j.buttonFill },
      ]}
    >
      <Text style={[sheet.buttonText, { color: inPractice ? j.muted : j.buttonInk }]}>
        {inPractice ? copy.teacherAddedToFrontier : copy.teacherAddToFrontier}
      </Text>
    </Pressable>
  );
}

/** Word study for the word at `loc` ("chapter:verse:position"). */
export function WordSheet({ loc }: { loc: string }) {
  const j = useJariya();
  const userWordHighlighted = useUserHighlights((s) => s.words.includes(loc));
  const mushafWordHighlighted = useMushafHighlights((s) => Boolean(s.words[loc]));
  const wordHighlighted = userWordHighlighted || mushafWordHighlighted;
  const toggleWord = useUserHighlights((s) => s.toggleWord);
  const handleToggleWord = () => {
    toggleWord(loc);
    const mh = useMushafHighlights.getState();
    if (mh.words[loc]) mh.erase([loc]);
    else mh.paint([loc]);
  };
  const [c = '', v = '', p = ''] = loc.split(':');
  const verseKey = `${c}:${v}`;
  const { verse, settled, error, refetch } = useVerse(verseKey);
  const learnerId = useActiveLearnerId();
  const me = useMe();
  const activeLearner = me.data?.learners.find((l) => l.id === learnerId) ?? null;
  const isAdult = activeLearner?.ageBand === '18_plus';
  const uiLang = useLanguageCode();
  const tutorLang: 'en' | 'ar' | 'ha' = uiLang === 'ar' || uiLang === 'ha' ? uiLang : 'en';
  const knownWords = useKnownWords(learnerId, Number(c));
  const grammar = useWordGrammar(loc);
  const wordRoot = useWordRoot(loc);
  const rootVal = wordRoot.data?.root?.letters ?? null;
  const hausaCog = useHausaCognate(learnerId, rootVal, uiLang === 'ha' && Boolean(rootVal));
  const ayahSyntax = useAyahSyntax(learnerId, verseKey);
  const word = verse?.words.find((w) => w.location === loc);
  // The ayah's real words, in order, so the sheet can step to a neighbour without closing.
  const steps = (verse?.words ?? []).filter((w) => w.charType !== 'end');
  const at = steps.findIndex((w) => w.location === loc);
  const prevLoc = at > 0 ? steps[at - 1].location : null;
  const nextLoc = at >= 0 && at < steps.length - 1 ? steps[at + 1].location : null;
  const stepTo = (to: string | null) => {
    if (to) router.setParams({ loc: to });
  };
  const lemma = grammar.data?.lemma ?? '';
  // Known from practice (the server's verdict) or because the reader said so here.
  const knownFromPractice = !!lemma && !!knownWords.data?.lemmas.includes(lemma);
  const knownByHand = useKnownByHand((s) => !!lemma && s.lemmas.includes(lemma));
  const isKnown = knownFromPractice || knownByHand;
  const script = useReaderSettings((s) => s.script);
  const tajweed = useReaderSettings((s) => s.tajweed);
  const readerStyle = useReaderSettings((s) => s.readerStyle);
  const fontScale = useReaderSettings((s) => s.fontScale) ?? 1;
  const translationScale = useReaderSettings((s) => s.translationScale) ?? 1;
  const face = arabicFace(script);
  const segments = tajweed && (script === 'uthmani' || script === 'naskh') && word?.textTajweed
    ? parseTajweed(word.textTajweed)
    : null;

  // The rules marked in this word, each once, whether or not the colours are switched on.
  const wordRules = rulesIn(word?.textTajweed);

  let body;
  if (word) {
    const heroFont = 40 * face.sizeFactor * fontScale;
    body = (
      <>
        <Glass testID="word-sheet-hero" style={styles.hero}>
          <Text style={[styles.translation, { color: j.ink, fontSize: 20 * translationScale }]}>
            {word.translation.text}
          </Text>
          {word.transliteration.text !== '' && (
            <Text style={[styles.transliteration, { color: j.muted, fontSize: 16 * translationScale }]}>
              {word.transliteration.text}
            </Text>
          )}
          <Text
            accessibilityRole="header"
            accessibilityLanguage="ar"
            style={[
              styles.word,
              {
                fontFamily: face.family,
                fontSize: heroFont,
                lineHeight: heroFont * Math.max(face.lineRatio, 2.25),
                color: j.accent,
              },
            ]}
          >
            {segments
              ? segments.map((segment, i) => (
                  <Text
                    key={`${i}-${segment.text}`}
                    accessibilityLanguage="ar"
                    style={segment.rule ? { color: tajweedColour(segment.rule, readerStyle, j.bg) } : undefined}
                  >
                    {segment.text}
                  </Text>
                ))
              : (script === 'indopak' ? nastaliqText(wordText(word, script)) : wordText(word, script))}
          </Text>
          <Text style={[sheet.label, styles.location, { color: j.muted }]}>{copy.wordLocation(p, verseKey)}</Text>
          {isKnown ? (
            <Text
              accessibilityLabel={copy.knownWord}
              style={{ alignSelf: 'flex-start', color: j.accent, fontFamily: 'Inter-Medium', fontSize: 12 }}
            >
              {copy.knownWord}
            </Text>
          ) : null}
          {lemma && !knownFromPractice ? (
            <Pressable
              testID="word-know"
              accessibilityRole="switch"
              accessibilityLabel={copy.wordKnow}
              accessibilityState={{ checked: knownByHand }}
              onPress={() => {
                void haptics.tick();
                useKnownByHand.getState().toggle(lemma);
              }}
              style={({ pressed }) => [
                sheet.button,
                styles.compactBtn,
                { alignSelf: 'flex-start', opacity: pressed ? 0.85 : 1 },
                knownByHand ? { backgroundColor: j.accent } : { borderWidth: 1.5, borderColor: j.outline },
              ]}
            >
              <Text style={[sheet.buttonText, styles.compactBtnText, { color: knownByHand ? j.buttonInk : j.ink }]}>
                {knownByHand ? copy.wordKnowOn : copy.wordKnow}
              </Text>
            </Pressable>
          ) : null}
        </Glass>
        {(prevLoc || nextLoc) && (
          <View testID="word-steps" style={styles.steps}>
            {[
              [copy.wordPrev, prevLoc],
              [copy.wordNext, nextLoc],
            ].map(([label, to]) => (
              <Pressable
                key={label}
                accessibilityRole="button"
                accessibilityLabel={label ?? undefined}
                accessibilityState={{ disabled: !to }}
                disabled={!to}
                onPress={() => stepTo(to)}
                style={({ pressed }) => [
                  sheet.button,
                  styles.compactBtn,
                  styles.step,
                  { backgroundColor: j.goldFaint, opacity: !to ? 0.4 : pressed ? 0.85 : 1 },
                ]}
              >
                <Text style={[sheet.buttonText, styles.compactBtnText, { color: j.ink }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {wordRules.length > 0 && (
          <Glass testID="word-tajweed" style={styles.rules}>
            <Text accessibilityRole="header" style={[sheet.label, { color: j.muted }]}>{copy.wordTajweed}</Text>
            {wordRules.map((r) => (
              <View key={r.rule} testID={`word-tajweed-${r.rule}`} style={styles.rule}>
                <View accessibilityElementsHidden style={[styles.ruleDot, { backgroundColor: tajweedColour(r.rule, readerStyle, j.bg) }]} />
                <View style={styles.ruleBody}>
                  <Text style={{ color: j.ink, fontFamily: 'Inter-Medium', fontSize: 14 * translationScale }}>{r.name}</Text>
                  <Text style={{ color: j.muted, fontSize: 13 * translationScale, lineHeight: 19 * translationScale }}>{r.description}</Text>
                </View>
              </View>
            ))}
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={copy.tajweedLegendTitle}
              onPress={() => {
                void haptics.tick();
                router.push(`/reader/tajweed?chapter=${loc.split(':')[0]}` as never);
              }}
              hitSlop={8}
            >
              <Text style={{ color: j.goldText, fontFamily: 'Inter-Medium', fontSize: 14 }}>{`${copy.tajweedLegendTitle} ›`}</Text>
            </Pressable>
          </Glass>
        )}
        <WordGrammarLine location={loc} quiet />
        <WordRootSection location={loc} />
        <HausaCognateChip cognate={hausaCog.data?.cognate ?? null} isHausaUi={uiLang === 'ha'} />
        {(ayahSyntax.data?.balaghah ?? []).map((note) => (
          <BalaghahContrastCard key={note.id} note={note} lang={tutorLang} />
        ))}
        <UstadhSheet
          learnerId={learnerId}
          isAdult={isAdult}
          verseKey={verseKey}
          wordPos={Number(p) || null}
          lang={tutorLang}
        />
        <Glass testID="word-actions-card" style={styles.actions}>
          <Text accessibilityRole="header" style={[styles.sectionTitle, { color: j.ink }]}>
            {copy.wordActionsTitle}
          </Text>
          <View style={styles.quickActionRow}>
            {word.audioUrl && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={copy.play}
                onPress={() => word.audioUrl && void usePlayer.getState().playWord(word.audioUrl)}
                style={[sheet.button, styles.compactBtn, { backgroundColor: j.buttonFill }]}
              >
                <Icon name="sound" color={j.buttonInk} size={18} />
                <Text style={[sheet.buttonText, styles.compactBtnText, { color: j.buttonInk }]}>{copy.play}</Text>
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={wordHighlighted ? copy.removeHighlight : copy.highlightWord}
              onPress={handleToggleWord}
              style={[sheet.button, styles.compactBtn, { borderWidth: 1, borderColor: j.outline, backgroundColor: j.surface }]}
            >
              <Icon name="bookmark" color={j.ink} size={18} />
              <Text style={[sheet.buttonText, styles.compactBtnText, { color: j.ink }]}>
                {wordHighlighted ? copy.removeHighlight : copy.highlightWord}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.readerTafsir}
              onPress={() => router.push(`/reader/tafsir?key=${verseKey}` as never)}
              style={[sheet.button, styles.compactBtn, { borderWidth: 1, borderColor: j.outline, backgroundColor: j.surface }]}
            >
              <Icon name="tafsir" color={j.ink} size={18} />
              <Text style={[sheet.buttonText, styles.compactBtnText, { color: j.ink }]}>{copy.tafsir}</Text>
            </Pressable>
          </View>
          <View style={styles.quickActionRow}>
            <AddToPractice loc={loc} />
            {inMvp('playground') ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Practice this Ayah in Playground"
                onPress={() => router.push(`/practice/playground?chapter=${c}&verse=${v}&start=quiz` as never)}
                style={[sheet.button, styles.compactBtn, { borderWidth: 1, borderColor: j.goldBadge, backgroundColor: j.goldFaint }]}
              >
                <Icon name="sparkle" color={j.goldText} size={18} />
                <Text style={[sheet.buttonText, styles.compactBtnText, { color: j.ink }]}>Playground Quiz</Text>
              </Pressable>
            ) : null}
          </View>
        </Glass>
        <WordLemmaSection location={loc} quiet variant="cards" />
      </>
    );
  } else if (error) {
    body = <ErrorCard error={error} message={copy.errorWord} onRetry={refetch} />;
  } else if (settled) {
    body = <Text style={[sheet.rowText, { color: j.soft }]}>{copy.wordSheetNotFound}</Text>;
  } else {
    body = <Shimmer width="100%" height={120} radius={16} />;
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {body}
    </ScrollView>
  );
}

function rulesIn(markup: string | null | undefined) {
  if (!markup) return [];
  const seen = new Set<TajweedRule>();
  for (const segment of parseTajweed(markup)) if (segment.rule) seen.add(segment.rule);
  return TAJWEED_RULES.filter((r) => seen.has(r.rule));
}

const styles = StyleSheet.create({
  rules: { padding: 16, gap: 12, borderRadius: 20 },
  rule: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  ruleDot: { width: 12, height: 12, borderRadius: 6, marginTop: 4 },
  ruleBody: { flex: 1, gap: 2 },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24, gap: 16 },
  hero: { padding: 20, gap: 8, borderRadius: 24, alignItems: 'center' },
  word: { textAlign: 'center', writingDirection: 'rtl' },
  transliteration: { fontFamily: 'Inter-Regular', fontStyle: 'italic', fontSize: 16, textAlign: 'center' },
  translation: { fontFamily: 'Fraunces-SemiBold', fontSize: 20, textAlign: 'center' },
  location: { textAlign: 'center' },
  actions: { padding: 16, gap: 10, borderRadius: 20 },
  sectionTitle: { fontFamily: 'Fraunces-SemiBold', fontSize: 18 },
  steps: { flexDirection: 'row', gap: 8 },
  step: { flex: 1 },
  quickActionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  compactBtn: { paddingHorizontal: 14, minHeight: 44 },
  compactBtnText: { fontSize: 14.5 },
});
