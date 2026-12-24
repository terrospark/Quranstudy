import { arabicLineHeight } from '../../theme/arabicLine';
import { router } from '../../navigation/router';
import { openAyahWords, openWord } from '../reader/ayahActions';
import { memo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import type { Word } from '../../api/types';
import { useAyahRoots } from '../../api/roots';
import { useTafsir } from '../../api/tafsir';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useTafsirReading } from '../../state/tafsirReading';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { Icon } from '../../ui/icons';
import { quranLtr } from '../../ui/quranDirection';
import { Shimmer } from '../../ui/Shimmer';
import { arabicFace, wordText } from '../reader/script';
import { nastaliqText } from '../reader/MushafLines';
import type { Script } from '../reader/readerSettings';
import { readerWords } from '../reader/text/readerWords';
import { formBadgeText } from '../roots/grammarTerms';
import { ROW_HOLD_MS } from '../reader/MushafFace';
import { MushafWordText } from '../teacher/MushafAyah';
import { wordPageText } from '../roots/wordPageText';
import { TafsirText } from './TafsirText';
import { readingStyleColors, type TafsirReadingStyle } from '../../theme/readingStyles';

type Tab = 'translation' | 'tafsir' | 'roots';

const openSheet = (key: string, level: 'simple' | 'moderate') =>
  router.push(`/reader/tafsir?key=${key}&level=${level}` as never);

/** Simple tafsir under one ayah. Mounted only once the Tafsir tab is chosen, so nothing fetches before. */
function InlineTafsir({
  verseKey,
  readerStyle,
  translationScale = 1,
}: {
  verseKey: string;
  readerStyle: TafsirReadingStyle;
  translationScale?: number;
}) {
  const j = useJariya();
  const language = useTafsirReading((state) => state.language);
  const { data, error, refetch } = useTafsir('simple', verseKey, true, language);
  if (error && !data) {
    return (
      <Pressable accessibilityRole="button" onPress={(event) => { event.stopPropagation(); void refetch(); }} style={styles.link}>
        <Text style={[styles.linkText, { color: j.soft }]}>
          {copy.errorTafsir} · <Text style={{ color: j.goldText }}>{copy.retry}</Text>
        </Text>
      </Pressable>
    );
  }
  if (!data) {
    return (
      <View style={styles.loading} testID={`tafsir-loading-${verseKey}`}>
        <Shimmer width="100%" height={14} />
        <Shimmer width={180} height={14} />
      </View>
    );
  }
  const first = data.covers[0] ?? verseKey;
  if (first !== verseKey) {
    // The passage is shown once, on the first ayah it explains.
    return (
        <Pressable accessibilityRole="link" onPress={(event) => { event.stopPropagation(); openSheet(first, 'simple'); }} style={styles.link}>
        <Text style={[styles.linkText, { color: j.goldText }]}>{copy.tafsirExplainedWith(first)}</Text>
      </Pressable>
    );
  }
  return (
    <View style={styles.inline}>
      {data.source ? (
        <Text accessibilityElementsHidden style={[styles.inlineSource, { color: j.muted }]}>
          {data.source}
        </Text>
      ) : null}
      {data.html ? (
        <TafsirText html={data.html} size={15.5 * translationScale} language={language} {...(readerStyle === 'classic' ? {} : { style: readerStyle })} />
      ) : (
        <Text style={[styles.linkText, { color: j.soft }]}>{copy.tafsirEmpty}</Text>
      )}
      <Pressable accessibilityRole="link" onPress={(event) => { event.stopPropagation(); openSheet(verseKey, 'moderate'); }} style={styles.link}>
        <Text style={[styles.linkText, { color: j.goldText }]}>{copy.tafsirReadMore}</Text>
      </Pressable>
    </View>
  );
}

/** Inline triliteral roots & morphology study under an ayah, fetched only when the Roots tab is selected. */
function InlineRoots({
  verseKey,
  words = [],
  script = 'uthmani',
  readerStyle,
  translationScale = 1,
}: {
  verseKey: string;
  words?: readonly Word[];
  script?: Script;
  readerStyle: TafsirReadingStyle;
  translationScale?: number;
}) {
  const j = useJariya();
  const colors = readingStyleColors(readerStyle, j);
  const isStyled = readerStyle !== 'classic';
  const textColor = isStyled ? colors.text : j.ink;
  const softColor = isStyled ? withAlpha(colors.text, 0.82) : j.soft;
  const mutedColor = isStyled ? withAlpha(colors.text, 0.65) : j.muted;
  const cardBg = isStyled ? withAlpha(colors.text, 0.045) : j.surface;
  const borderColor = isStyled ? withAlpha(colors.text, 0.14) : j.outline;
  const accentColor = isStyled ? colors.accent : j.goldText;
  const accentBg = isStyled ? withAlpha(colors.accent, 0.14) : j.goldFaint;
  const face = arabicFace(script);

  const { data, isPending } = useAyahRoots(verseKey, true);
  if (isPending && !data) {
    return (
      <View style={styles.loading} testID={`roots-loading-${verseKey}`}>
        <Shimmer width="100%" height={58} radius={14} />
        <Shimmer width="100%" height={58} radius={14} />
      </View>
    );
  }

  const wordByLocation = new Map(words.map((w) => [w.location, w]));
  const entries = data ?? [];
  const withRoots = entries.filter((item) => item.root?.letters);
  const particles = entries.filter((item) => !item.root?.letters);
  const uniqueRootsCount = new Set(withRoots.map((item) => item.root!.letters)).size;
  const totalWordsCount = words.length || entries.length;

  return (
    <View style={styles.rootsContainer}>
      {/* Summary Header Bar */}
      <View style={[styles.rootsSummaryBar, { backgroundColor: cardBg, borderColor }]}>
        <View style={styles.rootsSummaryLeft}>
          <View style={[styles.rootsSummaryDot, { backgroundColor: accentColor }]} />
          <Text style={[styles.rootsSummaryText, { color: textColor }]}>
            {withRoots.length > 0
              ? [wordPageText('rootCount', { n: uniqueRootsCount }), ...(totalWordsCount > 0 ? [wordPageText('wordsTitle', { n: totalWordsCount })] : [])].join(' · ')
              : copy.wordsAndRoots}
          </Text>
        </View>
        <Pressable
          accessibilityRole="link"
          onPress={(event) => {
            event.stopPropagation();
            openAyahWords(verseKey);
          }}
          hitSlop={6}
        >
          <Text style={[styles.rootsAllLink, { color: accentColor }]}>{`${copy.wordsAndRoots} ›`}</Text>
        </Pressable>
      </View>

      {/* Detailed Morphological & Root Cards */}
      {withRoots.length > 0 ? (
        <View style={styles.rootCardsStack}>
          {withRoots.map((item) => {
            const rootObj = item.root!;
            const letters = rootObj.letters.split('').join(' ');
            const rootMeanings = Array.isArray(rootObj.meaning) ? rootObj.meaning : [];
            const occurrences = typeof rootObj.occurrences === 'number' && rootObj.occurrences > 0 ? rootObj.occurrences : null;
            const matchedWord = wordByLocation.get(item.location);
            // The ayah's own word or none: a dictionary form never stands in for it.
            const rawArabic = matchedWord ? wordText(matchedWord, script) : '';
            const displayArabic = script === 'indopak' ? nastaliqText(rawArabic) : rawArabic;
            const gloss = matchedWord?.translation.text || item.gloss || '';
            const translit = matchedWord?.transliteration.text || '';
            const wordPos = matchedWord?.position ?? item.location.split(':')[2];
            const formBadge = formBadgeText(item.formLabel);

            return (
              <Pressable
                key={item.location}
                testID={`inline-root-card-${item.location}`}
                accessibilityRole="button"
                accessibilityLabel={gloss ? wordPageText('rootAndGloss', { letters, gloss }) : copy.wordsHeroRoot(letters)}
                onPress={(event) => {
                  event.stopPropagation();
                  openWord(item.location);
                }}
                style={[styles.rootCard, { backgroundColor: cardBg, borderColor }]}
              >
                {/* Top Row: Root Medallion Pill + Root Meaning/Stats + Ayah Word & Audio */}
                <View style={styles.rootCardTop}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={wordPageText('exploreRoot', { letters })}
                    onPress={(event) => {
                      event.stopPropagation();
                      router.push(`/root/${encodeURIComponent(rootObj.letters)}` as never);
                    }}
                    hitSlop={4}
                    style={[
                      styles.rootMedallionPill,
                      { backgroundColor: accentBg, borderColor: withAlpha(accentColor, 0.35) },
                    ]}
                  >
                    <Text
                      accessibilityLanguage="ar"
                      style={[styles.rootLettersText, { color: accentColor, fontSize: 18 * translationScale }]}
                    >
                      {letters}
                    </Text>
                    <Text accessibilityElementsHidden style={[styles.rootPillTag, { color: accentColor }]}>
                      {`${wordPageText('rootTag')} ›`}
                    </Text>
                  </Pressable>

                  <View style={styles.rootMetaCol}>
                    {rootMeanings.length > 0 ? (
                      <Text
                        numberOfLines={2}
                        style={[
                          styles.rootCoreMeaning,
                          { color: textColor, fontSize: 13.5 * translationScale, lineHeight: 18.5 * translationScale },
                        ]}
                      >
                        {rootMeanings.slice(0, 3).join(' · ')}
                      </Text>
                    ) : gloss ? (
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.rootCoreMeaning,
                          { color: textColor, fontSize: 13.5 * translationScale },
                        ]}
                      >
                        {gloss}
                      </Text>
                    ) : null}
                    {occurrences !== null && (
                      <Text style={[styles.rootFreqText, { color: mutedColor, fontSize: 11.5 * translationScale }]}>
                        {copy.countTimes(occurrences)}
                      </Text>
                    )}
                  </View>

                  {displayArabic !== '' && (
                    <View style={styles.wordColRight}>
                      <View style={styles.wordArabicRow}>
                        {matchedWord?.audioUrl && (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={wordPageText('listenWord', { n: wordPos })}
                            onPress={(event) => {
                              event.stopPropagation();
                              if (matchedWord.audioUrl) {
                                void haptics.select();
                                void usePlayer.getState().playWord(matchedWord.audioUrl);
                              }
                            }}
                            hitSlop={9}
                            style={[styles.wordAudioBtn, { backgroundColor: accentBg }]}
                          >
                            <Icon name="sound" size={13} color={accentColor} />
                          </Pressable>
                        )}
                        {matchedWord && script === 'uthmani' ? (
                          <MushafWordText
                            word={matchedWord}
                            size={22 * translationScale}
                            wait={ROW_HOLD_MS}
                            color={textColor}
                            accessibilityLabel={null}
                            style={styles.wordArabicSample}
                          />
                        ) : (
                        <Text
                          accessibilityLanguage="ar"
                          style={[
                            styles.wordArabicSample,
                            {
                              color: textColor,
                              fontFamily: face.family,
                              fontSize: 22 * face.sizeFactor * translationScale,
                              lineHeight: Math.round(22 * face.sizeFactor * Math.min(2.1, face.lineRatio) * translationScale),
                            },
                          ]}
                        >
                          {displayArabic}
                        </Text>
                        )}
                      </View>
                    </View>
                  )}
                </View>

                {/* Bottom Row: Word Contextual Meaning, Transliteration & Morphology Chips */}
                <View style={[styles.rootCardBottom, { borderTopColor: withAlpha(borderColor, 0.7) }]}>
                  <View style={styles.wordGlossWrap}>
                    {wordPos ? (
                      <Text style={[styles.wordPosBadge, { color: mutedColor }]}>{`#${wordPos}`}</Text>
                    ) : null}
                    {gloss !== '' && (
                      <Text
                        numberOfLines={1}
                        style={[styles.wordContextGloss, { color: softColor, fontSize: 13 * translationScale }]}
                      >
                        {`“${gloss}”`}
                      </Text>
                    )}
                    {translit !== '' && (
                      <Text
                        numberOfLines={1}
                        style={[styles.wordTranslit, { color: mutedColor, fontSize: 12 * translationScale }]}
                      >
                        {translit}
                      </Text>
                    )}
                  </View>

                  <View style={styles.morphBadgesRow}>
                    {formBadge && (
                      <View style={[styles.morphBadge, { backgroundColor: withAlpha(textColor, 0.06), borderColor }]}>
                        <Text style={[styles.morphBadgeText, { color: softColor }]}>{formBadge}</Text>
                      </View>
                    )}
                    {item.lemma && (
                      <View style={[styles.morphBadge, { backgroundColor: withAlpha(textColor, 0.06), borderColor }]}>
                        <Text style={[styles.morphBadgeText, { color: mutedColor }]}>{`${readerWords('lemma')} `}</Text>
                        <Text accessibilityLanguage="ar" style={[styles.morphLemmaArabic, { color: textColor }]}>
                          {item.lemma}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {/* Particles & Unrooted Words Strip */}
      {particles.length > 0 && (
        <View style={[styles.particlesCard, { backgroundColor: cardBg, borderColor }]}>
          <Text style={[styles.particlesLabel, { color: mutedColor }]}>
            {wordPageText('particles')}
          </Text>
          <View style={styles.particlesRow}>
            {particles.map((item) => {
              const matchedWord = wordByLocation.get(item.location);
              // The ayah's own word or none: a dictionary form never stands in for it.
              const rawArabic = matchedWord ? wordText(matchedWord, script) : '';
              const displayArabic = script === 'indopak' ? nastaliqText(rawArabic) : rawArabic;
              const gloss = matchedWord?.translation.text || item.gloss || '';
              if (!displayArabic && !gloss) return null;
              return (
                <Pressable
                  key={item.location}
                  accessibilityRole="button"
                  accessibilityLabel={`${displayArabic} ${gloss}`.trim()}
                  onPress={(event) => {
                    event.stopPropagation();
                    openWord(item.location);
                  }}
                  style={[styles.particleChip, { backgroundColor: withAlpha(textColor, 0.05), borderColor }]}
                >
                  {matchedWord && script === 'uthmani' ? (
                    <MushafWordText word={matchedWord} size={17} wait={ROW_HOLD_MS} color={textColor} accessibilityLabel={null} />
                  ) : displayArabic !== '' ? (
                    <Text accessibilityLanguage="ar" style={[styles.particleArabic, { color: textColor, fontFamily: face.family }]}>
                      {displayArabic}
                    </Text>
                  ) : null}
                  {gloss !== '' && (
                    <Text style={[styles.particleGloss, { color: mutedColor }]}>{gloss}</Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
    </View>
  );
}

interface Props {
  verseKey: string;
  words?: readonly Word[];
  script?: Script;
  translations: { id: number; text: string }[];
  translationScale?: number;
  readerStyle?: TafsirReadingStyle;
}

/** Under an ayah: its translation, inline tafsir, or rich triliteral roots & morphology study. */
export const AyahStudy = memo(function AyahStudy({
  verseKey,
  words,
  script = 'uthmani',
  translations,
  translationScale = 1,
  readerStyle = 'classic',
}: Props) {
  const j = useJariya();
  const translationColors = readingStyleColors(readerStyle, j);
  const [tab, setTab] = useState<Tab>('translation');
  const [trackedVerseKey, setTrackedVerseKey] = useState(verseKey);
  if (trackedVerseKey !== verseKey) {
    setTrackedVerseKey(verseKey);
    if (tab !== 'translation') setTab('translation');
  }
  const choose = (t: Tab) => {
    if (t === tab) return;
    void haptics.select();
    setTab(t);
  };
  const tabButton = (t: Tab, label: string) => {
    const on = tab === t;
    return (
      <Pressable
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{ selected: on }}
        onPress={(event) => { event.stopPropagation(); choose(t); }}
        style={styles.tab}
      >
        <Text style={[styles.tabText, { color: readerStyle === 'classic' ? (on ? j.ink : j.muted) : translationColors.text, opacity: readerStyle === 'classic' || on ? 1 : 0.6, borderBottomColor: on ? j.goldText : 'transparent' }]}>
          {label}
        </Text>
      </Pressable>
    );
  };
  return (
    <View>
      <View accessibilityRole="tablist" accessibilityLabel={copy.tafsirTabs} style={styles.tabs}>
        {tabButton('translation', copy.translationTab)}
        {tabButton('tafsir', copy.tafsir)}
        {tabButton('roots', copy.rootsTab)}
      </View>
      {tab === 'translation' ? (
        translations.map((t) => (
          <Text
            key={t.id}
            style={[
              styles.translation,
              {
                color: readerStyle === 'classic' ? j.soft : translationColors.text,
                fontSize: 14.5 * translationScale,
                lineHeight: 22 * translationScale,
              },
            ]}
          >
            {t.text}
          </Text>
        ))
      ) : tab === 'tafsir' ? (
        <InlineTafsir verseKey={verseKey} readerStyle={readerStyle} translationScale={translationScale} />
      ) : (
        <InlineRoots
          verseKey={verseKey}
          words={words}
          script={script}
          readerStyle={readerStyle}
          translationScale={translationScale}
        />
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: 8, marginTop: 2 },
  tab: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  tabText: { fontFamily: font.uiMedium, fontSize: 13, paddingBottom: 3, borderBottomWidth: 1.5 },
  translation: { fontFamily: 'Inter-Regular', fontSize: 14.5, lineHeight: 22 },
  inline: { gap: 6, paddingTop: 2 },
  inlineSource: { fontFamily: font.uiSemiBold, fontSize: 11.5, letterSpacing: 0.3 },
  rootsContainer: { gap: 10, paddingTop: 4 },
  rootsSummaryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  rootsSummaryLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rootsSummaryDot: { width: 6, height: 6, borderRadius: 3 },
  rootsSummaryText: { fontFamily: font.uiSemiBold, fontSize: 12.5 },
  rootsAllLink: { fontFamily: font.uiSemiBold, fontSize: 12.5 },
  rootCardsStack: { gap: 8 },
  rootCard: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  rootCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rootMedallionPill: {
    minWidth: 68,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rootLettersText: {
    fontFamily: 'AmiriQuran',
    lineHeight: 28,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  rootPillTag: {
    fontFamily: font.uiSemiBold,
    fontSize: 9.5,
    letterSpacing: 0.6,
    marginTop: -2,
  },
  rootMetaCol: {
    flex: 1,
    gap: 2,
  },
  rootCoreMeaning: {
    fontFamily: font.uiSemiBold,
  },
  rootFreqText: {
    fontFamily: font.ui,
  },
  wordColRight: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  wordArabicRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  wordAudioBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wordArabicSample: {
    ...quranLtr,
    writingDirection: 'rtl',
    textAlign: 'right',
  },
  rootCardBottom: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 7,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  wordGlossWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  wordPosBadge: {
    fontFamily: font.uiSemiBold,
    fontSize: 11,
  },
  wordContextGloss: {
    fontFamily: font.uiMedium,
  },
  wordTranslit: {
    fontFamily: font.ui,
    fontStyle: 'italic',
  },
  morphBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  morphBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  morphBadgeText: {
    fontFamily: font.uiMedium,
    fontSize: 11,
  },
  morphLemmaArabic: {
    fontFamily: 'AmiriQuran',
    fontSize: 14,
    lineHeight: arabicLineHeight(14),
  },
  particlesCard: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 7,
  },
  particlesLabel: {
    fontFamily: font.uiSemiBold,
    fontSize: 11,
    letterSpacing: 0.3,
  },
  particlesRow: {
    ...quranLtr,
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    gap: 8,
  },
  particleChip: {
    ...quranLtr,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  particleArabic: {
    fontSize: 17,
    lineHeight: 26,
  },
  particleGloss: {
    fontFamily: font.ui,
    fontSize: 11.5,
  },
  loading: { gap: 8, paddingVertical: 4 },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { fontFamily: font.uiMedium, fontSize: 14 },
});
