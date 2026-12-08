import { router } from 'expo-router';
import { openAyahWords, playFromAyah } from './ayahActions';
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { AccessibleTextInput as TextInput } from '../../ui/AccessibleTextInput';
import { useActiveLearnerId, useChapters, useMarkDone, useRecitation, useDailyPortion } from '../../api/queries';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useGuestNudges } from '../guest/guestNudges';
import { useBookmarks, type AyahMemoConfidence, type AyahMemoStatus } from '../../state/bookmarks';
import { blend, withAlpha } from '../../theme/contrast';
import { statusInk } from '../../theme/status';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { ErrorCard } from '../../ui/ErrorCard';
import { Glass } from '../../ui/Glass';
import { Icon, type IconName } from '../../ui/icons';
import { AyahShareCard, shareAyahCard, shareAyahPicture } from './AyahShareCard';
import { MATCH_APP_PAPER, type MushafStyleId } from './mushafStyles';
import { SharePictureActions } from './SharePictureActions';
import { AYAH_NOTE_MAX, useAyahNotes } from './ayahNotes';
import { useReaderSettings } from './readerSettings';
import { useNowPlayingMeta } from './useNowPlayingMeta';
import { sheet } from './sheetStyles';
import { chapterOf, useVerse } from './useVerse';
import { useUserHighlights } from './userHighlights';
import { MUSHAF_HIGHLIGHT_COLOURS, MUSHAF_HIGHLIGHT_INK, useMushafHighlights, type MushafHighlightColour } from './mushafHighlights';
import { translationForDisplay } from './VerseTile';
import { inMvp } from '../mvp';
import Svg, { Path } from 'react-native-svg';
import { ayahMenuText } from './text/ayahMenu';

const memoLabel = (status: AyahMemoStatus): string =>
  status === 'memorized' ? copy.memoMemorized : status === 'learning' ? copy.memoLearningTap : copy.memoStart;

const LOOP_COUNT = 5;

const REP_TARGETS: readonly (3 | 5 | 10 | 20)[] = [3, 5, 10, 20];

function formatRelativeReview(nextReviewAt: number | null): string {
  if (!nextReviewAt) return copy.hifzNotScheduled;
  const diffMs = nextReviewAt - Date.now();
  if (diffMs <= 0) return copy.hifzDueToday;
  const days = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  return days === 1 ? copy.hifzDueTomorrow : copy.hifzDueInDays(days);
}

/** What can be done with one ayah: preview & share its illuminated card, play from it, track memorization, and mark it done. */
export function AyahActions({ verseKey }: { verseKey: string }) {
  const j = useJariya();
  const chapter = chapterOf(verseKey);
  const verseNumber = Number(verseKey.split(':')[1]) || 1;
  const reciterId = useReaderSettings((s) => s.reciterId);
  const reciterKind = useReaderSettings((s) => s.reciterKind);
  const reciterSource = useReaderSettings((s) => s.reciterSource);
  const defaultMushafStyle = useReaderSettings((s) => s.mushafStyle);
  const [shareStyleId, setShareStyleId] = useState<MushafStyleId>(
    // The share card is a printed page: "Match app" shares on the green paper.
    !defaultMushafStyle || defaultMushafStyle === MATCH_APP_PAPER ? 'green' : defaultMushafStyle,
  );
  const { data: ayahs, error, refetch } = useRecitation(reciterId, chapter, reciterKind, reciterSource);
  const { verse } = useVerse(verseKey);
  const chaptersResult = useChapters();
  const chapterMeta = chaptersResult?.data?.find((c) => c.id === chapter);
  const meta = useNowPlayingMeta(chapter);
  const learnerId = useActiveLearnerId();
  const portion = useDailyPortion(learnerId).data?.portion;
  const markDone = useMarkDone(learnerId);
  const canMark = !!portion?.keys.includes(verseKey) && !portion.done.includes(verseKey);
  const userAyahHighlighted = useUserHighlights((s) => s.ayahs.includes(verseKey));
  const mushafAyahHighlighted = useMushafHighlights((s) => Boolean(s.ayahs[verseKey]));
  const ayahHighlighted = userAyahHighlighted || mushafAyahHighlighted;
  const toggleAyah = useUserHighlights((s) => s.toggleAyah);
  const toggleMushafAyah = useMushafHighlights((s) => s.toggleAyah);
  const memoStatus = useBookmarks((s) => s.memos[verseKey] ?? 'new');
  const memoDetailsMap = useBookmarks((s) => s.memoDetails);
  const memosMap = useBookmarks((s) => s.memos);
  const saved = useBookmarks((s) => s.items.some((item) => item.verseKey === verseKey));
  const toggleBookmark = useBookmarks((s) => s.toggleBookmark);
  const cycleMemo = useBookmarks((s) => s.cycleMemo);
  const setMemoStatus = useBookmarks((s) => s.setMemoStatus);
  const incrementMemoRep = useBookmarks((s) => s.incrementMemoRep);
  const setMemoRepsTarget = useBookmarks((s) => s.setMemoRepsTarget);
  const recordMemoReview = useBookmarks((s) => s.recordMemoReview);

  const memoDetail = useMemo(() => {
    const existing = memoDetailsMap[verseKey];
    return existing
      ? { ...existing, status: memoStatus }
      : {
          verseKey,
          chapter,
          status: memoStatus,
          repsCompleted: 0,
          repsTarget: 10 as const,
          reviewsCount: 0,
          confidence: null,
          lastReviewedAt: null,
          nextReviewAt: null,
          updatedAt: 0,
        };
  }, [chapter, memoDetailsMap, memoStatus, verseKey]);

  const chapterStats = useMemo(() => {
    const prefix = `${chapter}:`;
    let learning = 0;
    let memorized = 0;
    for (const [k, st] of Object.entries(memosMap)) {
      if (!k.startsWith(prefix)) continue;
      if (st === 'learning') learning++;
      else if (st === 'memorized') memorized++;
    }
    return { learning, memorized, totalVertices: chapterMeta?.versesCount ?? 0 };
  }, [chapter, chapterMeta?.versesCount, memosMap]);

  const arabicText = verse?.textUthmani
    ?? verse?.words?.filter((w) => w.charType !== 'end').map((w) => w.textUthmani).join(' ')
    ?? '';
  const rawTranslation = verse?.translations?.[0]?.text ?? '';
  const englishText = rawTranslation ? translationForDisplay(rawTranslation) : '';
  const surahNameSimple = chapterMeta?.nameSimple ?? meta.surahName ?? copy.surahNumber(chapter);

  const playFromHere = () => {
    if (!ayahs) return;
    void haptics.tick();
    router.back();
    playFromAyah(chapter, ayahs, verseKey, { meta });
  };
  const mark = () => {
    markDone.mutate(verseKey);
    void haptics.tick();
    router.back();
  };
  /** Saves this very ayah to Bookmarks (or takes it back out); the sheet stays open so the row can confirm it. */
  const toggleSaved = () => {
    const nowSaved = toggleBookmark(chapter, verseNumber, verse?.pageNumber);
    if (nowSaved) useGuestNudges.getState().noteBookmark();
    void haptics.tick();
  };
  const markColour = useMushafHighlights((s) => s.ayahs[verseKey]);
  // A swatch marks this ayah in that colour; the one already on takes the mark off. The sheet stays open.
  const pickMarker = (colour: MushafHighlightColour) => {
    const off = markColour === colour;
    useMushafHighlights.getState().setAyahColour(verseKey, off ? null : colour);
    if (off === userAyahHighlighted) toggleAyah(verseKey);
    void haptics.tick();
  };
  const note = useAyahNotes((s) => s.notes[verseKey]?.text ?? '');
  const [noteDraft, setNoteDraft] = useState<string | null>(null);
  const saveNote = () => {
    useAyahNotes.getState().setNote(verseKey, noteDraft ?? '');
    setNoteDraft(null);
    void haptics.tick();
  };
  const deleteNote = () => {
    useAyahNotes.getState().removeNote(verseKey);
    setNoteDraft(null);
    void haptics.tick();
  };
  const toggleHighlight = () => {
    toggleAyah(verseKey);
    toggleMushafAyah(verseKey);
    void haptics.tick();
    router.back();
  };
  const shareCard = useRef<ComponentRef<typeof View>>(null);
  const [copied, setCopied] = useState(false);
  const ayahText = () =>
    englishText
      ? `${arabicText}\n\n“${englishText}”\n— ${surahNameSimple} (${verseKey})`
      : `${arabicText}\n— ${surahNameSimple} (${verseKey})`;
  const shareAyahText = async () => {
    void haptics.tick();
    await Share.share({ message: ayahText() });
  };
  // Copy puts the words on the clipboard and says so on the row itself; the sheet stays open.
  const copyAyahText = async () => {
    void haptics.tick();
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Clipboard = require('expo-clipboard') as { setStringAsync: (text: string) => Promise<boolean> };
      await Clipboard.setStringAsync(ayahText());
      setCopied(true);
    } catch {
      await Share.share({ message: ayahText() });
    }
  };
  const shareAyah = async () => {
    // A real picture first; the older file-and-text share only if the picture cannot be made.
    if (await shareAyahPicture(shareCard, `${surahNameSimple} ${verseKey}`)) return;
    await shareAyahCard({
      verseKey,
      verseNumber: verse?.verseNumber ?? verseNumber,
      arabicText,
      englishText,
      surahNameSimple,
      surahNameArabic: chapterMeta?.nameArabic,
      juzNumber: verse?.juzNumber,
      pageNumber: verse?.pageNumber,
      styleId: shareStyleId,
    });
  };
  const handleCycleMemo = () => {
    void haptics.tick();
    cycleMemo(verseKey);
  };
  const loopThisAyah = () => {
    if (!ayahs) return;
    void haptics.tick();
    router.back();
    playFromAyah(chapter, ayahs, verseKey, {
      range: 'ayah',
      prefs: { repeatAyah: LOOP_COUNT, repeatRange: 1, rate: 1, translationAudio: false },
      meta,
    });
  };

  const repFraction = Math.min(1, memoDetail.repsCompleted / Math.max(1, memoDetail.repsTarget));
  // Status is the same green and amber in every theme (never the accent), stepped only as far as it must to read on the sheet,
  // on top of the wash of itself it is drawn on (up to 16%).
  const statusGrounds = [blend(j.sheet, j.bg), blend(j.card, j.bg)];
  const statusAccent =
    memoStatus === 'memorized'
      ? statusInk('memorized', statusGrounds, 4.5, 0.16)
      : memoStatus === 'learning'
        ? statusInk('learning', statusGrounds, 4.5, 0.16)
        : j.accent;

  return (
    <ScrollView contentContainerStyle={sheet.body}>
      <Text accessibilityRole="header" style={[sheet.heading, { color: j.ink }]}>{copy.ayahActionsTitle}</Text>
      <Text style={[styles.ayahRef, { color: j.muted }]}>{copy.ayahRef(surahNameSimple, verseNumber)}</Text>

      <AyahShareCard
        verseKey={verseKey}
        verseNumber={verse?.verseNumber ?? verseNumber}
        arabicText={arabicText}
        englishText={englishText}
        surahNameSimple={surahNameSimple}
        surahNameArabic={chapterMeta?.nameArabic}
        revelationPlace={chapterMeta?.revelationPlace}
        juzNumber={verse?.juzNumber}
        pageNumber={verse?.pageNumber}
        styleId={shareStyleId}
        onChangeStyleId={setShareStyleId}
        cardRef={shareCard}
      />
      <SharePictureActions card={shareCard} onShare={() => void shareAyah()} />

      {/* Detailed Hifz & Spaced-Repetition Tracker Card */}
      <Glass testID="hifz-tracker-card" style={[styles.hifzCard, { borderColor: withAlpha(statusAccent, 0.35) }]}>
        <View style={styles.hifzHeaderRow}>
          <View style={styles.hifzTitleGroup}>
            <View style={[styles.hifzBadgeIcon, { backgroundColor: withAlpha(statusAccent, 0.14) }]}>
              <Icon name="target" color={statusAccent} size={17} />
            </View>
            <View>
              <Text style={[styles.hifzTitle, { color: j.ink }]}>{copy.hifzTitle}</Text>
              <Text style={[styles.hifzSubtitle, { color: j.muted }]}>
                {chapterStats.totalVertices > 0
                  ? copy.hifzSurahProgress(surahNameSimple, chapterStats.memorized, chapterStats.learning, chapterStats.totalVertices)
                  : copy.hifzSurahProgressNoTotal(chapterStats.memorized, chapterStats.learning)}
              </Text>
            </View>
          </View>
          <View testID="hifz-status-pill" style={[styles.statusPill, { backgroundColor: withAlpha(statusAccent, 0.14) }]}>
            <Text style={[styles.statusPillText, { color: statusAccent }]}>
              {copy.hifzStatus(memoStatus)}
            </Text>
          </View>
        </View>

        {/* 3-Stage Segmented Stage Picker */}
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={copy.hifzStageGroup}
          style={[styles.stageRow, { backgroundColor: withAlpha(j.ink, 0.05) }]}
        >
          {(
            [
              { id: 'new', label: copy.hifzStageChip('new') },
              { id: 'learning', label: copy.hifzStageChip('learning') },
              { id: 'memorized', label: copy.hifzStageChip('memorized') },
            ] as const
          ).map((stage) => {
            const active = memoStatus === stage.id;
            return (
              <Pressable
                key={stage.id}
                testID={`hifz-stage-${stage.id}`}
                accessibilityRole="radio"
                accessibilityLabel={copy.hifzStageSpoken(stage.id)}
                accessibilityState={{ selected: active }}
                hitSlop={{ top: 5, bottom: 5 }}
                onPress={() => {
                  void haptics.select();
                  setMemoStatus(verseKey, stage.id);
                }}
                style={[
                  styles.stageChip,
                  active && {
                    backgroundColor: j.card,
                    borderColor: withAlpha(statusAccent, 0.45),
                    borderWidth: 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.stageChipText,
                    {
                      color: active ? statusAccent : j.muted,
                      fontFamily: active ? font.uiSemiBold : font.uiMedium,
                    },
                  ]}
                >
                  {stage.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Repetition Counter & Target Goal Bar */}
        <View style={styles.repSection}>
          <View style={styles.repHeader}>
            <Text style={[styles.repLabel, { color: j.ink }]}>
              {copy.hifzRepetitions(memoDetail.repsCompleted, memoDetail.repsTarget)}
            </Text>
            <View style={styles.targetChipsRow}>
              {REP_TARGETS.map((target) => {
                const active = memoDetail.repsTarget === target;
                return (
                  <Pressable
                    key={target}
                    testID={`hifz-rep-target-${target}`}
                    accessibilityRole="button"
                    accessibilityLabel={copy.hifzRepTarget(target)}
                    accessibilityState={{ selected: active }}
                    hitSlop={{ top: 11, bottom: 11 }}
                    onPress={() => {
                      void haptics.select();
                      setMemoRepsTarget(verseKey, target);
                    }}
                    style={[
                      styles.targetMiniChip,
                      {
                        backgroundColor: active ? withAlpha(statusAccent, 0.16) : 'transparent',
                        borderColor: active ? statusAccent : j.outline,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.targetMiniText,
                        { color: active ? statusAccent : j.muted },
                      ]}
                    >
                      {`${target}×`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={[styles.repProgressTrack, { backgroundColor: withAlpha(j.ink, 0.08) }]}>
            <View
              style={[
                styles.repProgressFill,
                {
                  backgroundColor: statusAccent,
                  width: `${Math.round(repFraction * 100)}%`,
                },
              ]}
            />
          </View>

          <View style={styles.repControlsRow}>
            <Pressable
              testID="hifz-rep-decrement"
              accessibilityRole="button"
              accessibilityLabel={copy.hifzRepDecrease}
              hitSlop={{ top: 4, bottom: 4 }}
              disabled={memoDetail.repsCompleted <= 0}
              onPress={() => {
                void haptics.tick();
                incrementMemoRep(verseKey, -1);
              }}
              style={[
                styles.repStepBtn,
                { borderColor: j.outline, opacity: memoDetail.repsCompleted <= 0 ? 0.4 : 1 },
              ]}
            >
              <Text style={[styles.repStepBtnText, { color: j.ink }]}>−1</Text>
            </Pressable>

            <Pressable
              testID="hifz-rep-increment"
              accessibilityRole="button"
              accessibilityLabel={copy.hifzRepLog}
              hitSlop={{ top: 4, bottom: 4 }}
              onPress={() => {
                void haptics.tick();
                incrementMemoRep(verseKey, 1);
              }}
              style={[styles.repPrimaryBtn, { backgroundColor: withAlpha(statusAccent, 0.15), borderColor: statusAccent }]}
            >
              <Text style={[styles.repPrimaryBtnText, { color: statusAccent }]}>{copy.hifzRepRecited}</Text>
            </Pressable>

            {ayahs ? (
              <Pressable
                testID="hifz-loop-5x"
                accessibilityRole="button"
                accessibilityLabel={copy.hifzLoopSpoken(LOOP_COUNT)}
                hitSlop={{ top: 4, bottom: 4 }}
                onPress={loopThisAyah}
                style={[styles.repLoopBtn, { backgroundColor: j.goldFaint, borderColor: j.glassEdge }]}
              >
                <Icon name="play" color={j.ink} size={13} />
                <Text style={[styles.repLoopBtnText, { color: j.ink }]}>{copy.hifzLoop(LOOP_COUNT)}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        {/* Spaced-Repetition Confidence Check-In & Review Schedule */}
        <View style={[styles.reviewSection, { borderTopColor: j.glassEdge }]}>
          <View style={styles.reviewMetaRow}>
            <Text style={[styles.reviewLabel, { color: j.muted }]}>
              {copy.hifzReviews(memoDetail.reviewsCount, formatRelativeReview(memoDetail.nextReviewAt))}
            </Text>
            {memoDetail.confidence && (
              <Text style={[styles.confidenceTag, { color: statusAccent }]}>
                {copy.hifzLast(memoDetail.confidence)}
              </Text>
            )}
          </View>
          <View style={styles.confidenceRow}>
            {(
              [
                { id: 'hard', label: copy.hifzRating('hard') },
                { id: 'good', label: copy.hifzRating('good') },
                { id: 'easy', label: copy.hifzRating('easy') },
              ] as { id: AyahMemoConfidence; label: string }[]
            ).map((c) => {
              const selected = memoDetail.confidence === c.id;
              return (
                <Pressable
                  key={c.id}
                  testID={`hifz-confidence-${c.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={copy.hifzRateSpoken(c.id)}
                  accessibilityState={{ selected }}
                  hitSlop={{ top: 6, bottom: 6 }}
                  onPress={() => {
                    void haptics.select();
                    recordMemoReview(verseKey, c.id);
                  }}
                  style={[
                    styles.confidenceBtn,
                    {
                      backgroundColor: selected ? withAlpha(statusAccent, 0.16) : 'transparent',
                      borderColor: selected ? statusAccent : j.outline,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.confidenceBtnText,
                      {
                        color: selected ? statusAccent : j.ink,
                        fontFamily: selected ? font.uiSemiBold : font.uiMedium,
                      },
                    ]}
                  >
                    {c.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </Glass>

      <Glass style={styles.card}>
        <View testID="ayah-quick-row" style={[styles.quickRow, { borderBottomColor: j.glassEdge }]}>
          <QuickButton
            glyph={QUICK_GLYPH.save}
            filled={saved}
            on={saved}
            text={saved ? ayahMenuText.saved : ayahMenuText.save}
            label={saved ? copy.unsaveAyah : copy.saveAyah}
            onPress={toggleSaved}
          />
          <QuickButton
            glyph={QUICK_GLYPH.copy}
            done={copied}
            text={copied ? copy.copiedAyah : ayahMenuText.copy}
            label={copied ? copy.copiedAyah : copy.copyAyah}
            onPress={() => void copyAyahText()}
          />
          <QuickButton glyph={QUICK_GLYPH.share} text={ayahMenuText.share} label={copy.shareAyah} onPress={() => void shareAyah()} />
          <QuickButton
            glyph={QUICK_GLYPH.note}
            on={!!note}
            text={note ? copy.noteEdit : ayahMenuText.note}
            label={note ? copy.noteEdit : copy.noteAdd}
            onPress={() => setNoteDraft(noteDraft === null ? note : null)}
          />
        </View>
        {noteDraft === null && note ? (
          <Text testID="ayah-note-text" numberOfLines={3} style={[styles.noteText, { color: j.muted, borderBottomColor: j.outline }]}>
            {note}
          </Text>
        ) : null}
        {noteDraft !== null ? (
          <View testID="ayah-note-editor" style={[styles.noteBox, { borderBottomColor: j.outline }]}>
            <TextInput
              testID="ayah-note-input"
              accessibilityLabel={copy.noteLabel}
              value={noteDraft}
              onChangeText={setNoteDraft}
              placeholder={copy.notePlaceholder}
              placeholderTextColor={j.muted}
              multiline
              autoFocus
              maxLength={AYAH_NOTE_MAX}
              style={[styles.noteInput, { color: j.ink, borderColor: j.outline, backgroundColor: withAlpha(j.ink, 0.04) }]}
            />
            <Text style={[styles.noteHint, { color: j.muted }]}>{copy.noteLocal}</Text>
            <View style={styles.noteButtons}>
              {note ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={copy.noteDelete}
                  onPress={deleteNote}
                  style={({ pressed }) => [sheet.button, styles.noteButton, { backgroundColor: withAlpha(j.ink, 0.06), opacity: pressed ? 0.85 : 1 }]}
                >
                  <Text style={[sheet.buttonText, styles.noteButtonText, { color: j.ink }]}>{copy.noteDelete}</Text>
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={copy.noteSave}
                onPress={saveNote}
                style={({ pressed }) => [sheet.button, styles.noteButton, { backgroundColor: j.accent, opacity: pressed ? 0.85 : 1 }]}
              >
                <Text style={[sheet.buttonText, styles.noteButtonText, { color: j.buttonInk }]}>{copy.noteSave}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
        <Item icon="palette" label={ayahHighlighted ? copy.removeHighlight : copy.highlightAyah} onPress={toggleHighlight} />
        <View
          testID="ayah-marker-colours"
          accessibilityRole="radiogroup"
          accessibilityLabel={copy.markerColour}
          style={[styles.markers, { borderBottomColor: j.outline }]}
        >
          <Text style={[styles.markersLabel, { color: j.muted }]}>{copy.markerColour}</Text>
          <View style={styles.markerDots}>
            {MUSHAF_HIGHLIGHT_COLOURS.map((colour) => {
              const on = markColour === colour;
              return (
                <Pressable
                  key={colour}
                  testID={`ayah-marker-${colour}`}
                  accessibilityRole="radio"
                  accessibilityLabel={copy.markerNames[colour]}
                  accessibilityState={{ selected: on }}
                  onPress={() => pickMarker(colour)}
                  style={[styles.markerRing, on && { borderColor: j.ink }]}
                >
                  <View style={[styles.markerDot, { backgroundColor: MUSHAF_HIGHLIGHT_INK[colour] }]}>
                    {on ? <Icon name="check" size={14} color="#FFFFFF" /> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
        {ayahs ? <Item icon="play" label={copy.playFromHere} onPress={playFromHere} /> : null}
        <Item icon="list" label={copy.wordsAndRoots} chevron onPress={() => openAyahWords(verseKey)} />
        {inMvp('playground') ? (
          <Item
            icon="sparkle"
            label={copy.practiceInPlayground}
            chevron
            onPress={() => router.push(`/practice/playground?chapter=${chapter}&verse=${verseNumber}&start=quiz` as never)}
          />
        ) : null}
        <Item icon="tafsir" label={copy.tafsir} chevron onPress={() => router.push(`/reader/tafsir?key=${verseKey}`)} />
        <Item icon="target" label={memoLabel(memoStatus)} onPress={handleCycleMemo} />
        <Item icon="share" label={copy.copyShareText} last={!canMark} onPress={() => void shareAyahText()} />
        {canMark && <Item icon="check" label={copy.markDone} last onPress={mark} />}
      </Glass>
      {error && !ayahs && <ErrorCard error={error} message={copy.errorAyah} onRetry={() => void refetch()} />}
    </ScrollView>
  );
}

/** The prototype's quick-row glyphs (24-unit line paths), drawn in the theme ink. */
const QUICK_GLYPH = {
  save: 'M6 4h12v17l-6-4.5L6 21z',
  copy: 'M9 9h11v11H9zM5 15V4h11',
  share: 'M12 15V3M7 8l5-5 5 5M5 13v7h14v-7',
  note: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
} as const;

/** One of the four quick buttons: a glyph over a short word, at least 60 pt tall; `on` tints it in the accent. */
function QuickButton({
  glyph,
  text,
  label,
  onPress,
  on = false,
  filled = false,
  done = false,
}: {
  glyph: string;
  text: string;
  label: string;
  onPress: () => void;
  on?: boolean;
  filled?: boolean;
  done?: boolean;
}) {
  const j = useJariya();
  const ink = on ? j.tintInk : j.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.quickButton,
        on
          ? { backgroundColor: j.tintFill, borderColor: j.accent, borderWidth: 1.5 }
          : { borderColor: j.outline },
        { opacity: pressed ? 0.85 : 1 },
      ]}
    >
      {done ? (
        <Icon name="check" color={ink} size={20} />
      ) : (
        <Svg width={20} height={20} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Path
            d={glyph}
            stroke={ink}
            strokeWidth={1.9}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill={filled ? ink : 'none'}
          />
        </Svg>
      )}
      <Text numberOfLines={1} style={[styles.quickText, { color: ink }]}>
        {text}
      </Text>
    </Pressable>
  );
}

function Item({
  icon,
  label,
  onPress,
  disabled = false,
  chevron = false,
  last = false,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  chevron?: boolean;
  last?: boolean;
}) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        sheet.row,
        styles.row,
        !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: j.glassEdge },
        { opacity: disabled ? 0.5 : 1 },
      ]}
    >
      <View style={[styles.iconWrap, { backgroundColor: j.goldFaint }]}>
        <Icon name={icon} color={j.ink} size={18} />
      </View>
      <Text style={[sheet.rowText, { color: j.ink }]}>{label}</Text>
      {chevron && (
        <Text accessibilityElementsHidden style={{ color: j.muted, fontSize: 20 }}>
          ›
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  quickRow: { flexDirection: 'row', gap: 8, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  quickButton: {
    flex: 1,
    minHeight: 60,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 4,
  },
  quickText: { fontFamily: font.uiSemiBold, fontSize: 12 },
  noteText: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20, paddingBottom: 12, paddingLeft: 38, borderBottomWidth: StyleSheet.hairlineWidth },
  noteBox: { gap: 8, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  noteInput: { minHeight: 96, maxHeight: 220, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: 12, fontFamily: 'Inter-Regular', fontSize: 16, lineHeight: 22, textAlignVertical: 'top' },
  noteHint: { fontFamily: 'Inter-Regular', fontSize: 12.5 },
  noteButtons: { flexDirection: 'row', gap: 8 },
  noteButton: { flex: 1, minHeight: 44 },
  noteButtonText: { fontSize: 14.5 },
  markers: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    paddingLeft: 38,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  markersLabel: { fontFamily: 'Inter-Regular', fontSize: 14 },
  markerDots: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  markerRing: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  markerDot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  card: {
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  hifzCard: {
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 12,
  },
  hifzHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  hifzTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  hifzBadgeIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hifzTitle: {
    fontFamily: font.uiSemiBold,
    fontSize: 15,
  },
  hifzSubtitle: {
    fontFamily: font.ui,
    fontSize: 11.5,
    marginTop: 1,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusPillText: {
    fontFamily: font.uiSemiBold,
    fontSize: 11.5,
  },
  stageRow: {
    flexDirection: 'row',
    borderRadius: 12,
    padding: 3,
    gap: 4,
  },
  stageChip: {
    flex: 1,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageChipText: {
    fontSize: 12.5,
  },
  repSection: {
    gap: 8,
  },
  repHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  repLabel: {
    fontFamily: font.uiSemiBold,
    fontSize: 13,
  },
  targetChipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  targetMiniChip: {
    paddingHorizontal: 7,
    height: 22,
    borderRadius: 7,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  targetMiniText: {
    fontFamily: font.uiSemiBold,
    fontSize: 10.5,
  },
  repProgressTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  repProgressFill: {
    height: '100%',
    borderRadius: 3,
  },
  repControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  repStepBtn: {
    width: 42,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  repStepBtnText: {
    fontFamily: font.uiSemiBold,
    fontSize: 13,
  },
  repPrimaryBtn: {
    flex: 1,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  repPrimaryBtnText: {
    fontFamily: font.uiSemiBold,
    fontSize: 13,
  },
  repLoopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 11,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
  },
  repLoopBtnText: {
    fontFamily: font.uiSemiBold,
    fontSize: 12.5,
  },
  reviewSection: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    gap: 8,
  },
  reviewMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  reviewLabel: {
    fontFamily: font.uiMedium,
    fontSize: 12,
  },
  confidenceTag: {
    fontFamily: font.uiSemiBold,
    fontSize: 11,
    letterSpacing: 0.3,
  },
  confidenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  confidenceBtn: {
    flex: 1,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confidenceBtnText: {
    fontSize: 11.5,
  },
  row: {
    minHeight: 48,
  },
  ayahRef: {
    fontSize: 14,
    marginTop: -6,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
