import { arabicLineHeight } from '../../theme/arabicLine';
import { router } from '../../navigation/router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { usePlayer } from '../../audio/player';
import type { Word } from '../../api/types';
import type { WordRating } from '../../api/vocab';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Shimmer } from '../../ui/Shimmer';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { MAX_FONT_SCALE } from '../../theme/type';
import { wordText } from '../reader/script';
import { useWordPathSession, WORD_PATH_STAGES } from './useWordPathSession';

const RATINGS: readonly WordRating[] = ['again', 'hard', 'good', 'easy'];
const ratingLabel = (rating: WordRating) =>
  rating === 'again'
    ? copy.wordRateAgain
    : rating === 'hard'
      ? copy.wordRateHard
      : rating === 'good'
        ? copy.wordRateGood
        : copy.wordRateEasy;

/** Back to where the learner came from; a cold start lands on Learn. */
function leave() {
  if (router.canGoBack()) router.back();
  else router.replace('/learn');
}

function displayTranslation(value: string) {
  return value
    .replace(/<sup[^>]*>[\s\S]*?<\/sup>/g, '')
    .replace(/<[^>]+>/g, '')
    .trim();
}

export function WordPathScreen() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const session = useWordPathSession();
  const currentItem = session.selectedPathItem;
  const dueItem = session.currentDue;
  const target = session.word;
  const translation = displayTranslation(session.verse?.translations[0]?.text ?? '');

  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.readerBack}
          onPress={leave}
          style={styles.back}
        >
          <Text style={[styles.backText, { color: j.accent }]}>‹ {copy.readerBack}</Text>
        </Pressable>
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          style={[styles.title, { color: j.ink }]}
        >
          {copy.wordPathTitle}
        </Text>
        <View style={styles.back} />
      </View>

      <View style={styles.modes}>
        <ModeButton
          label={copy.wordPathTitle}
          selected={session.mode === 'path'}
          onPress={() => session.selectMode('path')}
        />
        <ModeButton
          label={session.remainingDue > 0 ? copy.wordPathReviewCount(session.remainingDue) : copy.wordPathReview}
          selected={session.mode === 'review'}
          onPress={() => session.selectMode('review')}
        />
      </View>

      {session.mode === 'path' ? (
        <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 28 }]}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.intro, { color: j.soft }]}>
            {copy.wordPathIntro}
          </Text>
          <Text style={[styles.stageNote, { color: j.accent }]}>
            {copy.wordPathNewLeft(session.newWordsRemainingToday)}
          </Text>
          <View style={[styles.capSetting, { borderColor: j.cardBorder }]}>
            <Text style={[styles.capLabel, { color: j.ink }]}>{copy.wordPathPerDay}</Text>
            <View style={styles.capControls}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={copy.wordPathPerDayLess}
                accessibilityState={{ disabled: session.newWordsPerDay <= 0 || session.settingPending }}
                disabled={session.newWordsPerDay <= 0 || session.settingPending}
                onPress={() => session.setNewWordsPerDay(session.newWordsPerDay - 1)}
                style={[styles.capButton, { borderColor: j.outline }]}
              >
                <Text style={[styles.capGlyph, { color: j.ink }]}>−</Text>
              </Pressable>
              <Text style={[styles.capValue, { color: j.ink }]}>{session.newWordsPerDay}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={copy.wordPathPerDayMore}
                accessibilityState={{ disabled: session.newWordsPerDay >= 50 || session.settingPending }}
                disabled={session.newWordsPerDay >= 50 || session.settingPending}
                onPress={() => session.setNewWordsPerDay(session.newWordsPerDay + 1)}
                style={[styles.capButton, { borderColor: j.outline }]}
              >
                <Text style={[styles.capGlyph, { color: j.ink }]}>+</Text>
              </Pressable>
            </View>
          </View>
          {session.settingError ? (
            <Text accessibilityRole="alert" style={[styles.errorText, { color: j.error }]}>
              {copy.wordPathLimitError}
            </Text>
          ) : null}
          {session.newWordsRemainingToday === 0 ? (
            <Text style={[styles.stageNote, { color: j.soft }]}>
              {copy.wordPathLimitReached}
            </Text>
          ) : null}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.stageRow}
          >
            {WORD_PATH_STAGES.map((count) => {
              const status = session.stages.find((item) => item.count === count);
              const selected = session.stage === count;
              return (
                <Pressable
                  key={count}
                  accessibilityRole="button"
                  accessibilityState={{ selected, disabled: status ? !status.unlocked : false }}
                  disabled={status ? !status.unlocked : false}
                  onPress={() => session.selectStage(count)}
                  style={[
                    styles.stage,
                    {
                      borderColor: selected ? j.accent : j.outline,
                      backgroundColor: selected ? j.chipOn : j.card,
                    },
                    status && !status.unlocked && styles.stageLocked,
                  ]}
                >
                  <Text style={[styles.stageTitle, { color: selected ? j.buttonInk : j.ink }]}>
                    {copy.wordPathStage(count)}
                  </Text>
                  <Text style={[styles.stageCoverage, { color: selected ? j.buttonInk : j.soft }]}>
                    {status ? `${Math.round(status.coverage * 100)}%` : '—'}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {session.activeStageStatus?.completed ? (
            <Text style={[styles.stageNote, { color: j.accent }]}>{copy.wordPathStageDone}</Text>
          ) : null}
          {!session.activeStageStatus?.unlocked && session.activeStageStatus ? (
            <Text style={[styles.stageNote, { color: j.soft }]}>
              {copy.wordPathStageLocked}
            </Text>
          ) : null}

          {currentItem ? (
            <View style={[styles.lesson, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
              <View style={styles.lessonHeading}>
                <View style={styles.lessonText}>
                  <Text accessibilityLanguage="ar" style={[styles.lemma, { color: j.ink }]}>
                    {currentItem.lemma}
                  </Text>
                  <Text style={[styles.gloss, { color: j.soft }]}>{currentItem.gloss}</Text>
                </View>
                <Text style={[styles.pos, { color: j.muted }]}>{currentItem.pos}</Text>
              </View>
              <View style={[styles.rule, { backgroundColor: j.outline }]} />
              <AyahExample
                arabic={session.verse?.words.filter((word) => word.charType === 'word') ?? []}
                targetLocation={currentItem.example}
                translation={translation}
                verseKey={currentItem.verseKey}
                textColor={j.ink}
                mutedColor={j.soft}
                highlightColor={j.accent}
              />
              {session.versesLoading ? <Shimmer width="100%" height={70} radius={12} /> : null}
              {session.versesError ? (
                <ErrorCard
                  error={session.versesError}
                  message={copy.errorVerses}
                  onRetry={session.retryVerses}
                />
              ) : null}
              <View style={styles.detailMeta}>
                <Text style={[styles.meta, { color: j.muted }]}>
                  {`${copy.wordPathRank(session.items.findIndex((item) => item.lemma === currentItem.lemma) + 1)} · ${copy.wordOccurrences(currentItem.occurrences)} · ${copy.wordPathSurahs(currentItem.surahSpread)}`}
                </Text>
                {target?.audioUrl ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={copy.wordPathPlayLabel}
                    onPress={() => void usePlayer.getState().playWord(target.audioUrl!)}
                  >
                    <Text style={[styles.play, { color: j.accent }]}>{copy.wordPathPlay}</Text>
                  </Pressable>
                ) : null}
              </View>
              {session.rootLetters ? (
                <View style={styles.related}>
                  <Text
                    style={[styles.relatedTitle, { color: j.soft }]}
                  >{copy.wordPathRelated(session.rootLetters)}</Text>
                  {session.root?.forms
                    .filter((form) => form.lemma && form.lemma !== currentItem.lemma)
                    .slice(0, 6)
                    .map((form) => (
                      <Text key={`${form.lemma}-${form.formLabel}`} style={[styles.form, { color: j.ink }]}>
                        {`${form.lemma} · ${form.gloss ?? form.formLabel}`}
                      </Text>
                    ))}
                  {session.rootLoading ? <Shimmer width="100%" height={38} radius={10} /> : null}
                </View>
              ) : null}
              {session.startError ? (
                <Text accessibilityRole="alert" style={[styles.errorText, { color: j.error }]}>
                  {session.startErrorCode === 'new_word_daily_cap_reached'
                    ? copy.wordPathLimitTryLater
                    : copy.errorPractice}
                </Text>
              ) : null}
              <ActionButton
                label={
                  session.startSuccess
                    ? currentItem.state === 'mastered'
                      ? copy.lessonKnown
                      : copy.wordPathInPath
                    : copy.wordPathStart
                }
                variant={session.startSuccess ? 'outline' : 'filled'}
                disabled={
                  session.startSuccess ||
                  session.startPending ||
                  !session.learnerId ||
                  session.newWordsRemainingToday <= 0
                }
                onPress={session.startWord}
              />
            </View>
          ) : null}

          <Text accessibilityRole="header" style={[styles.listHeading, { color: j.ink }]}>
            {copy.wordPathListTitle(session.stage, session.pathTotal)}
          </Text>
          {session.pathError ? (
            <ErrorCard error={session.pathError} message={copy.errorPractice} onRetry={session.retryPath} />
          ) : null}
          {session.pathLoading ? <Shimmer width="100%" height={180} radius={16} /> : null}
          {!session.pathLoading && !session.pathError && session.items.length === 0 ? (
            <Text style={[styles.empty, { color: j.soft }]}>
              {session.activeStageStatus?.unlocked
                ? copy.wordPathNoWords
                : copy.wordPathNoWordsLocked}
            </Text>
          ) : null}
          {session.items.map((item, index) => {
            const selected = currentItem?.lemma === item.lemma;
            const groupStarts = index === 0 || session.items[index - 1]?.groupKey !== item.groupKey;
            return (
              <View key={item.lemma}>
                {groupStarts ? <GroupHeading item={item} first={index === 0} /> : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${index + 1}. ${item.lemma}, ${item.gloss}, ${copy.wordOccurrencesLabel(item.occurrences)}`}
                  onPress={() => session.selectWord(item)}
                  style={[
                    styles.wordRow,
                    { borderBottomColor: j.cardBorder },
                    selected && { backgroundColor: j.card },
                  ]}
                >
                  <Text style={[styles.rank, { color: j.muted }]}>{index + 1}</Text>
                  <View style={styles.rowText}>
                    <Text accessibilityLanguage="ar" style={[styles.rowLemma, { color: j.ink }]}>
                      {item.lemma}
                    </Text>
                    <Text style={[styles.rowGloss, { color: j.soft }]}>{item.gloss}</Text>
                  </View>
                  <Text style={[styles.rowMeta, { color: j.muted }]}>
                    {copy.wordOccurrences(item.occurrences)}
                  </Text>
                  {item.state !== 'new' ? (
                    <View
                      accessibilityLabel={item.state === 'mastered' ? copy.lessonKnown : copy.filterLearning}
                      style={[
                        styles.statusDot,
                        { backgroundColor: item.state === 'mastered' ? j.accent : j.soft },
                      ]}
                    />
                  ) : null}
                </Pressable>
              </View>
            );
          })}
          {session.hasMore ? (
            <ActionButton label={copy.wordPathLoadMore} variant="tinted" onPress={session.loadMore} />
          ) : null}
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 28 }]}>
          {session.dueError ? (
            <ErrorCard error={session.dueError} message={copy.errorPractice} onRetry={session.retryDue} />
          ) : null}
          {session.dueLoading ? <Shimmer width="100%" height={180} radius={16} /> : null}
          {!session.dueLoading && !session.dueError && !dueItem ? (
            <View style={[styles.emptyCard, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
              <Text accessibilityRole="header" style={[styles.listHeading, { color: j.ink }]}>
                {copy.wordPathCaughtUp}
              </Text>
              <Text style={[styles.empty, { color: j.soft }]}>{copy.wordPathNothingDue}</Text>
            </View>
          ) : null}
          {dueItem ? (
            <View style={[styles.lesson, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
              <Text style={[styles.reviewProgress, { color: j.muted }]}>{copy.dueCount(session.remainingDue)}</Text>
              <Text accessibilityLanguage="ar" style={[styles.lemma, { color: j.ink }]}>
                {dueItem.lemma}
              </Text>
              {session.revealed ? (
                <>
                  <Text style={[styles.gloss, { color: j.soft }]}>{dueItem.gloss}</Text>
                  <View style={[styles.rule, { backgroundColor: j.outline }]} />
                  <AyahExample
                    arabic={session.verse?.words.filter((word) => word.charType === 'word') ?? []}
                    targetLocation={dueItem.example}
                    translation={translation}
                    verseKey={session.verse?.verseKey ?? ''}
                    textColor={j.ink}
                    mutedColor={j.soft}
                    highlightColor={j.accent}
                  />
                  {target?.audioUrl ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={copy.wordPathPlayLabel}
                      onPress={() => void usePlayer.getState().playWord(target.audioUrl!)}
                    >
                      <Text style={[styles.play, { color: j.accent }]}>{copy.wordPathPlay}</Text>
                    </Pressable>
                  ) : null}
                </>
              ) : (
                <ActionButton label={copy.wordPathReveal} variant="tinted" onPress={session.reveal} />
              )}
              {session.versesLoading && session.revealed ? (
                <Shimmer width="100%" height={70} radius={12} />
              ) : null}
              {session.versesError && session.revealed ? (
                <ErrorCard
                  error={session.versesError}
                  message={copy.errorVerses}
                  onRetry={session.retryVerses}
                />
              ) : null}
              {session.saveError ? (
                <View>
                  <Text accessibilityRole="alert" style={[styles.errorText, { color: j.error }]}>
                    {copy.wordPathSaveError}
                  </Text>
                  <ActionButton
                    label={copy.wordPathRetrySave}
                    variant="tinted"
                    disabled={session.reviewPending}
                    onPress={session.retryRate}
                  />
                </View>
              ) : session.revealed ? (
                <View style={styles.ratings}>
                  {RATINGS.map((rating) => (
                    <View key={rating} style={styles.ratingSlot}>
                      <ActionButton
                        label={`${ratingLabel(rating)} · ${dueItem?.nextIntervals[rating] ?? '—'}`}
                        variant={rating === 'good' ? 'filled' : 'outline'}
                        disabled={session.reviewPending}
                        onPress={() => void session.rate(rating)}
                      />
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

function ModeButton({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.modeButton,
        { borderColor: selected ? j.accent : j.outline, backgroundColor: selected ? j.card : 'transparent' },
      ]}
    >
      <Text style={[styles.modeText, { color: selected ? j.ink : j.soft }]}>{label}</Text>
    </Pressable>
  );
}

function AyahExample({
  arabic,
  targetLocation,
  translation,
  verseKey,
  textColor,
  mutedColor,
  highlightColor,
}: {
  arabic: Word[];
  targetLocation: string;
  translation: string;
  verseKey: string;
  textColor: string;
  mutedColor: string;
  highlightColor: string;
}) {
  return (
    <View style={styles.ayah}>
      <Text accessibilityLanguage="ar" style={[styles.ayahArabic, { color: textColor }]}>
        {arabic.map((word, index) => (
          <Text
            key={word.location}
            accessibilityLanguage="ar"
            style={
              word.location === targetLocation
                ? { color: highlightColor, textDecorationLine: 'underline' }
                : undefined
            }
          >
            {`${wordText(word, 'uthmani')}${index === arabic.length - 1 ? '' : ' '}`}
          </Text>
        ))}
      </Text>
      {translation ? <Text style={[styles.translation, { color: mutedColor }]}>{translation}</Text> : null}
      {verseKey ? <Text style={[styles.verseKey, { color: mutedColor }]}>{verseKey}</Text> : null}
    </View>
  );
}

/** The root a run of words shares. A word with no root is its own group: its name is not written twice. */
function GroupHeading({ item, first }: { item: { lemma: string; groupKey: string }; first: boolean }) {
  const j = useJariya();
  if (item.groupKey === item.lemma) return first ? null : <View style={styles.groupGap} />;
  return <Text style={[styles.groupHeading, { color: j.muted }]}>{item.groupKey}</Text>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  back: { minHeight: 44, minWidth: 64, justifyContent: 'center' },
  backText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 18 },
  modes: { flexDirection: 'row', gap: 8, paddingHorizontal: 20, paddingBottom: 8 },
  modeButton: {
    flex: 1,
    minHeight: 42,
    borderWidth: 1,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  modeText: { fontFamily: 'Inter-Medium', fontSize: 14 },
  body: { paddingHorizontal: 20, paddingTop: 12, gap: 12 },
  intro: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  stageRow: { gap: 8, paddingVertical: 2 },
  stage: {
    minWidth: 86,
    borderWidth: 1,
    borderRadius: 16,
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  stageLocked: { opacity: 0.48 },
  stageTitle: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  stageCoverage: { fontFamily: 'Inter-Regular', fontSize: 12, marginTop: 2 },
  stageNote: { fontFamily: 'Inter-Regular', fontSize: 13 },
  capSetting: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  capLabel: { fontFamily: 'Inter-Medium', fontSize: 14 },
  capControls: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  capButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  capGlyph: { fontFamily: 'Inter-SemiBold', fontSize: 20 },
  capValue: { minWidth: 24, textAlign: 'center', fontFamily: 'Inter-SemiBold', fontSize: 15 },
  lesson: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 12 },
  lessonHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  lessonText: { alignItems: 'center', flex: 1 },
  lemma: { fontFamily: 'AmiriQuran', fontSize: 36, writingDirection: 'rtl', textAlign: 'center' },
  gloss: { fontFamily: 'Inter-Medium', fontSize: 18, textAlign: 'center' },
  pos: { fontFamily: 'Inter-Medium', fontSize: 12 },
  rule: { height: StyleSheet.hairlineWidth },
  ayah: { gap: 8 },
  ayahArabic: {
    fontFamily: 'AmiriQuran',
    fontSize: 26,
    lineHeight: arabicLineHeight(26),
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  translation: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  verseKey: { fontFamily: 'Inter-Medium', fontSize: 12, textAlign: 'center' },
  detailMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  meta: { flex: 1, fontFamily: 'Inter-Regular', fontSize: 12 },
  play: { fontFamily: 'Inter-SemiBold', fontSize: 14, paddingVertical: 8, paddingHorizontal: 10 },
  related: { gap: 6 },
  relatedTitle: { fontFamily: 'Inter-Medium', fontSize: 13 },
  form: { fontFamily: 'Inter-Regular', fontSize: 14 },
  errorText: { fontFamily: 'Inter-Medium', fontSize: 14, lineHeight: 20 },
  listHeading: { fontFamily: 'Fraunces-SemiBold', fontSize: 19 },
  groupGap: { height: 16 },
  groupHeading: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 12,
    paddingTop: 12,
    paddingBottom: 4,
    letterSpacing: 0.4,
  },
  wordRow: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
  },
  rank: { width: 30, fontFamily: 'Inter-Medium', fontSize: 13 },
  rowText: { flex: 1 },
  rowLemma: { fontFamily: 'AmiriQuran', fontSize: 21, lineHeight: arabicLineHeight(21), writingDirection: 'rtl' },
  rowGloss: { fontFamily: 'Inter-Regular', fontSize: 13 },
  rowMeta: { fontFamily: 'Inter-Medium', fontSize: 12 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  empty: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 22 },
  emptyCard: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 8 },
  reviewProgress: { fontFamily: 'Inter-Medium', fontSize: 13, alignSelf: 'flex-end' },
  ratings: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ratingSlot: { flexGrow: 1, flexBasis: '45%' },
});
