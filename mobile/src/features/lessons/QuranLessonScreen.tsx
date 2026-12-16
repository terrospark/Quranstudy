import { router } from '../../navigation/router';
import { playOrToggleAyah } from '../reader/ayahActions';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { copy } from '../../copy';
import { arabicLineHeight } from '../../theme/arabicLine';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { arabicA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Glass } from '../../ui/Glass';
import { Icon } from '../../ui/icons';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Card } from '../../ui/primitives/Card';
import { Shimmer } from '../../ui/Shimmer';
import { useRecitation } from '../../api/queries';
import { usePlayer } from '../../audio/player';
import { MixedText } from '../grammar/MixedText';
import { useReaderSettings } from '../reader/readerSettings';
import { useNowPlayingMeta } from '../reader/useNowPlayingMeta';
import { LessonAyahWords, LessonDoneBadge, LessonProgress, LessonSegments, lessonStep } from './LessonParts';
import { learnText } from './learnText';
import { useLessonSession } from './useLessonSession';

function PlayLessonAyahButton({ chapter, verseKey, label }: { chapter: number; verseKey: string; label: string }) {
  const j = useJariya();
  const reciterId = useReaderSettings((s) => s.reciterId);
  const reciterKind = useReaderSettings((s) => s.reciterKind);
  const reciterSource = useReaderSettings((s) => s.reciterSource);
  const { data: ayahs } = useRecitation(reciterId, chapter, reciterKind, reciterSource);
  const meta = useNowPlayingMeta(chapter);
  const playing = usePlayer((s) => s.chapter === chapter && s.verseKey === verseKey && s.playing);
  if (!ayahs) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={playing ? copy.lessonPause : copy.lessonListen(label)}
      onPress={() => {
        playOrToggleAyah(chapter, ayahs, verseKey, {
          range: 'ayah',
          prefs: { repeatAyah: 1, repeatRange: 1, rate: 1, translationAudio: false },
          meta,
        });
      }}
      style={[styles.listenPill, { borderColor: j.accent, backgroundColor: j.goldFaint }]}
    >
      <Icon name={playing ? 'pause' : 'sound'} color={j.accent} size={16} />
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.listenText, { color: j.accent }]}>
        {playing ? copy.lessonPause : copy.lessonListen(label)}
      </Text>
    </Pressable>
  );
}

export function QuranLessonScreen({ lessonId, onClose }: { lessonId: string; onClose: () => void }) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const v = useLessonSession({ lessonId, onDone: onClose });

  const header = (label?: string, step?: { now: number; total: number; part: 0 | 1 | 2 }) => (
    <>
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel={copy.readerClose} onPress={onClose} style={styles.closeBtn}>
        <Icon name="close" color={j.ink} size={20} />
      </Pressable>
      {label ? (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.stageLabel, { color: j.soft }]}>
          {label}
        </Text>
      ) : (
        <View />
      )}
      <View style={styles.closeBtn} />
    </View>
    {step ? (
      <View style={styles.partsWrap}>
        <LessonProgress now={step.now} total={step.total} part={step.part} />
      </View>
    ) : null}
    </>
  );

  if (v.phase === 'loading') {
    return (
      <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
        {header()}
        <View style={styles.body}>
          <Shimmer width="100%" height={140} radius={16} />
          <Shimmer width="100%" height={100} radius={16} />
        </View>
      </View>
    );
  }

  if (v.phase === 'error' || v.phase === 'notfound') {
    return (
      <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
        {header()}
        <View style={styles.center}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.centerText, { color: j.soft }]}>
            {v.phase === 'error' ? copy.grammarLoadError : copy.lessonNotFound}
          </Text>
          {v.phase === 'error' ? <ActionButton label={copy.grammarRetry} variant="filled" onPress={v.retry} /> : null}
          <ActionButton label={copy.grammarEmptyAction} variant="tinted" onPress={onClose} />
        </View>
      </View>
    );
  }

  if (v.phase === 'teach') {
    const { item } = v;
    return (
      <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
        {header(copy.lessonTeachStep(v.index + 1, v.total), lessonStep(v))}
        <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 104 }]}>
          <Card style={styles.heroCard}>
            <Text {...arabicA11y} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.arabicTeach, { color: j.accent }]}>
              {item.arabic}
            </Text>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.meaning, { color: j.ink }]}>
              {item.meaning}
            </Text>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.translit, { color: j.soft }]}>
              {item.transliteration}
            </Text>
            <View style={styles.segmentWrap}>
              <LessonSegments segments={item.segments} />
            </View>
            <MixedText maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, styles.teachNote, { color: j.ink }]}>
              {item.grammarNote}
            </MixedText>
            <PlayLessonAyahButton
              chapter={v.lesson.apply.chapter}
              verseKey={v.lesson.apply.verseKey}
              label={v.lesson.apply.caption}
            />
          </Card>

          {item.root ? (
            <Card testID="lesson-root" style={[styles.sectionCard, { backgroundColor: j.goldFaint, borderColor: j.gold }]}>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.smallLabel, { color: j.goldText }]}>
                {copy.lessonRoot}
              </Text>
              <View style={[styles.rootTrunkBadge, { borderColor: j.gold, backgroundColor: j.goldFaint }]}>
                <Text {...arabicA11y} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.rootTrunkText, { color: j.ink }]}>
                  {item.root}
                </Text>
              </View>
              {item.rootOccurrences ? (
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.rootLine, { color: j.soft }]}>
                  {copy.lessonRootOccurs(item.rootOccurrences)}
                </Text>
              ) : null}
              <View style={styles.siblingGrid}>
                {(item.rootSiblings ?? []).map((sib, i) => (
                  <View
                    key={i}
                    style={[
                      styles.siblingCard,
                      {
                        borderColor: sib.known ? j.accent : j.outline,
                        backgroundColor: sib.known ? j.goldFaint : j.bg,
                      },
                    ]}
                  >
                    <View style={styles.siblingTop}>
                      <Text {...arabicA11y} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.segmentArabic, { color: j.ink }]}>
                        {sib.lemma}
                      </Text>
                      <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[styles.siblingBadge, { color: sib.known ? j.accent : j.muted }]}
                      >
                        {sib.known ? copy.lessonKnown : copy.lessonUpcoming}
                      </Text>
                    </View>
                    <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.segmentGloss, { color: j.soft }]}>
                      {sib.meaning}
                    </Text>
                  </View>
                ))}
              </View>
            </Card>
          ) : null}
        </ScrollView>
        <View pointerEvents="box-none" style={[styles.dockWrap, { bottom: insets.bottom + 16 }]}>
          <Glass kind="chrome" radius={36} testID="lesson-dock" style={styles.dock}>
            {v.canPrev ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={learnText.lessonBackOneStep}
                onPress={v.prev}
                style={[styles.dockBack, { backgroundColor: j.tintFill }]}
              >
                <Icon name="back" color={j.tintInk} size={22} />
              </Pressable>
            ) : null}
            <View style={styles.slot}>
              <ActionButton label={v.index + 1 < v.total ? copy.lessonNextWord : copy.lessonStartPractice} variant="filled" onPress={v.next} />
            </View>
          </Glass>
        </View>
      </View>
    );
  }

  if (v.phase === 'practice') {
    const { item, feedback } = v;
    return (
      <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
        {header(copy.lessonPracticeStep(v.index + 1, v.total), lessonStep(v))}
        <ScrollView contentContainerStyle={styles.body}>
          <MixedText accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.prompt, { color: j.ink }]}>
            {item.prompt}
          </MixedText>
          <Card style={styles.heroCard}>
            <Text {...arabicA11y} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.arabicHero, { color: j.ink }]}>
              {item.arabic}
            </Text>
          </Card>
          <View style={styles.options}>
            {v.options.map((opt, i) => {
              const border = opt.mark === 'right' ? j.chipOn : opt.mark === 'wrong' ? j.error : j.outline;
              const bg = opt.mark === 'right' ? j.chipOn : 'transparent';
              const ink = opt.mark === 'right' ? j.buttonInk : opt.mark === 'wrong' ? j.error : opt.mark === 'tried' ? j.muted : j.ink;
              return (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  accessibilityValue={
                    opt.mark === 'right' ? { text: copy.quizCorrect } : opt.mark === 'wrong' ? { text: copy.quizIncorrect } : undefined
                  }
                  disabled={opt.locked}
                  onPress={() => v.pick(i)}
                  style={[styles.option, { borderColor: border, backgroundColor: bg, opacity: opt.mark === 'tried' ? 0.45 : 1 }]}
                >
                  <MixedText maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.optionText, { color: ink }]}>
                    {opt.label}
                  </MixedText>
                  {opt.mark === 'right' || opt.mark === 'wrong' ? (
                    <View testID={`lesson-mark-${opt.mark}`} style={styles.optionMark}>
                      <Icon name={opt.mark === 'right' ? 'check' : 'close'} color={ink} size={18} />
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
          {feedback.tone !== 'idle' ? (
            <Card style={styles.sectionCard}>
              <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[styles.smallLabel, { color: feedback.tone === 'right' ? j.chipOn : feedback.tone === 'revealed' ? j.accent : j.error }]}
              >
                {feedback.status}
              </Text>
              <MixedText maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.ink }]}>
                {feedback.body}
              </MixedText>
            </Card>
          ) : null}
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: insets.bottom + 14, borderTopColor: j.cardBorder }]}>
          <View style={styles.footerRow}>
            {v.canRetry ? (
              <View style={styles.slot}>
                <ActionButton label={copy.grammarTryAgain} variant="tinted" onPress={v.retry} />
              </View>
            ) : null}
            <View style={styles.slot}>
              <ActionButton
                label={v.index + 1 < v.total ? copy.grammarNextQuestion : copy.lessonReadInAyah}
                variant={v.canAdvance ? 'filled' : 'outline'}
                disabled={!v.canAdvance}
                onPress={v.next}
              />
            </View>
          </View>
        </View>
      </View>
    );
  }

  if (v.phase === 'apply') {
    const selected = v.selectedWordIndex !== null ? v.apply.words[v.selectedWordIndex] : null;
    return (
      <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
        {header(copy.lessonReadStep, lessonStep(v))}
        <ScrollView contentContainerStyle={styles.body}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.prompt, { color: j.ink }]}>
            {copy.lessonReadBody(v.apply.caption)}
          </Text>
          <Card style={[styles.sectionCard, { borderColor: j.accent, borderWidth: 1.5 }]}>
            <LessonAyahWords words={v.apply.words} selected={v.selectedWordIndex} onSelect={v.selectWord} />
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.soft }]}>
              {v.apply.translation}
            </Text>
            <PlayLessonAyahButton chapter={v.apply.chapter} verseKey={v.apply.verseKey} label={v.apply.caption} />
          </Card>
          {selected ? (
            <Card style={styles.sectionCard}>
              <Text {...arabicA11y} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.segmentArabic, { color: j.ink }]}>
                {selected.arabic}
              </Text>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.meaning, { color: j.ink }]}>
                {selected.gloss}
              </Text>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.rootLine, { color: selected.known ? j.goldText : j.soft }]}>
                {selected.known ? copy.lessonLearnedHere : copy.lessonPreviewWord}
              </Text>
              {selected.root ? (
                <View style={styles.rootRow}>
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.rootLine, { color: j.soft }]}>
                    {copy.lessonRoot}
                  </Text>
                  <Text {...arabicA11y} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.segmentArabic, { color: j.ink }]}>
                    {selected.root}
                  </Text>
                </View>
              ) : null}
            </Card>
          ) : null}
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: insets.bottom + 14, borderTopColor: j.cardBorder }]}>
          {v.completeError ? (
            <Text
              testID="lesson-save-error"
              accessibilityLiveRegion="polite"
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              style={[styles.note, styles.footerError, { color: j.error }]}
            >
              {v.completeError}
            </Text>
          ) : null}
          <ActionButton
            label={v.completing ? copy.lessonSaving : copy.lessonComplete}
            variant="filled"
           
            disabled={v.completing}
            onPress={v.complete}
          />
        </View>
      </View>
    );
  }

  const opened = v.lesson.unlockedAyahs ?? [];
  const first = opened[0];

  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
      {header(copy.lessonCompleteTitle)}
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.doneTop}>
          <LessonDoneBadge />
          <Text {...arabicA11y} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.arabicHero, { color: j.ink }]}>
            {v.lesson.arabicTitle}
          </Text>
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.prompt, styles.centred, { color: j.ink }]}>
            {v.lesson.title}
          </Text>
          {v.place ? (
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.doneLine, styles.centred, { color: j.soft }]}>
              {copy.lessonCompletePlace(v.place.n, v.place.total, v.place.stage)}
            </Text>
          ) : null}
        </View>

        {v.itemsAdded !== null || v.occurrences !== null ? (
          <Card style={styles.sectionCard}>
            {v.itemsAdded !== null ? (
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.doneLine, { color: j.ink }]}>
                {copy.lessonItemsAdded(v.itemsAdded)}
              </Text>
            ) : null}
            {v.occurrences !== null ? (
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.doneLine, { color: j.goldText }]}>
                {copy.lessonOccurrences(v.occurrences)}
              </Text>
            ) : null}
          </Card>
        ) : null}

        {opened.length > 0 ? (
          <Card style={styles.sectionCard}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.doneLine, { color: j.ink }]}>
              {copy.lessonAyatOpen(opened.length)}
            </Text>
            {opened.map((a) => (
              <Text key={a.verseKey} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.doneRef, { color: j.soft }]}>
                {a.caption}
              </Text>
            ))}
          </Card>
        ) : null}
      </ScrollView>
      <View style={[styles.footer, styles.doneFooter, { paddingBottom: insets.bottom + 14, borderTopColor: j.cardBorder }]}>
        {first ? (
          <ActionButton
            label={copy.readSurah(first.caption)}
            variant="filled"
            onPress={() => router.push(`/reader/${first.chapter}?verse=${first.verse}`)}
          />
        ) : null}
        <ActionButton label={copy.backToLessons} variant={first ? 'tinted' : 'filled'} onPress={v.finish} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 },
  closeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  stageLabel: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
  body: { paddingHorizontal: 20, paddingBottom: 28, gap: 16 },
  heroCard: { padding: 20, alignItems: 'center', gap: 6 },
  sectionCard: { padding: 18, gap: 12 },
  partsWrap: { paddingHorizontal: 20, paddingBottom: 8 },
  arabicTeach: { fontFamily: 'AmiriQuran', fontSize: 44, lineHeight: arabicLineHeight(44), writingDirection: 'rtl', textAlign: 'center' },
  teachNote: { alignSelf: 'stretch' },
  segmentWrap: { alignSelf: 'stretch', marginTop: 8 },
  dockWrap: { position: 'absolute', left: 16, right: 16 },
  dock: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8 },
  dockBack: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  arabicHero: { fontFamily: 'AmiriQuran', fontSize: 38, lineHeight: arabicLineHeight(38), writingDirection: 'rtl', textAlign: 'center' },
  translit: { fontFamily: 'Inter-Medium', fontSize: 14 },
  meaning: { fontFamily: 'Fraunces-SemiBold', fontSize: 24, textAlign: 'center' },
  smallLabel: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  segmentArabic: { fontFamily: 'AmiriQuran', fontSize: 24, lineHeight: arabicLineHeight(24), writingDirection: 'rtl' },
  segmentGloss: { fontFamily: 'Inter-Regular', fontSize: 13 },
  note: { fontFamily: 'CrimsonPro-Regular', fontSize: 17, lineHeight: 25 },
  prompt: { fontFamily: 'Fraunces-SemiBold', fontSize: 22, lineHeight: 29 },
  options: { gap: 10 },
  rootLine: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  rootRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  option: { minHeight: 54, borderRadius: 14, borderWidth: 1.5, paddingHorizontal: 40, paddingVertical: 10, justifyContent: 'center', alignItems: 'center' },
  optionMark: { position: 'absolute', end: 14, top: 0, bottom: 0, justifyContent: 'center' },
  optionText: { fontFamily: 'Inter-Regular', fontSize: 16, textAlign: 'center' },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 20, paddingTop: 12 },
  footerError: { textAlign: 'center', marginBottom: 10 },
  footerRow: { flexDirection: 'row', gap: 12 },
  slot: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24, gap: 16 },
  doneTop: { alignItems: 'center', gap: 10, paddingVertical: 8 },
  centred: { textAlign: 'center' },
  doneLine: { fontFamily: 'Inter-Medium', fontSize: 16, lineHeight: 23 },
  doneRef: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 22 },
  doneFooter: { gap: 10 },
  centerText: { fontFamily: 'CrimsonPro-Regular', fontSize: 18, lineHeight: 26, textAlign: 'center' },
  rootTrunkBadge: { alignSelf: 'center', borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 18, paddingVertical: 6 },
  rootTrunkText: { fontFamily: 'AmiriQuran', fontSize: 28, lineHeight: arabicLineHeight(28), writingDirection: 'rtl' },
  siblingGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  siblingCard: { flexBasis: '47%', flexGrow: 1, borderWidth: 1, borderRadius: 12, padding: 10, gap: 4 },
  siblingTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  siblingBadge: { fontFamily: 'Inter-SemiBold', fontSize: 11 },
  listenPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginTop: 4,
  },
  listenText: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
});
