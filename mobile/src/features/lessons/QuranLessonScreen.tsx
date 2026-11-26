import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { arabicA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Card } from '../../ui/primitives/Card';
import { Shimmer } from '../../ui/Shimmer';
import { useRecitation } from '../../api/queries';
import { usePlayer } from '../../audio/player';
import { EightPointStar } from '../grammar/EightPointStar';
import { MixedText } from '../grammar/MixedText';
import { useReaderSettings } from '../reader/readerSettings';
import { useNowPlayingMeta } from '../reader/useNowPlayingMeta';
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
      accessibilityLabel={playing ? `Pause ${label}` : `Listen to ${label}`}
      onPress={() => {
        const player = usePlayer.getState();
        if (player.chapter === chapter && player.verseKey === verseKey) {
          player.toggle();
          return;
        }
        void player.playChapter(chapter, ayahs, verseKey, {
          range: 'ayah',
          prefs: { repeatAyah: 1, repeatRange: 1, rate: 1, translationAudio: false },
          meta,
        });
      }}
      style={[styles.listenPill, { borderColor: j.accent, backgroundColor: j.goldFaint }]}
    >
      <Icon name={playing ? 'pause' : 'sound'} color={j.accent} size={16} />
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.listenText, { color: j.accent }]}>
        {playing ? 'Pause recitation' : `Listen (${verseKey})`}
      </Text>
    </Pressable>
  );
}

export function QuranLessonScreen({ lessonId, onClose }: { lessonId: string; onClose: () => void }) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const v = useLessonSession({ lessonId, onDone: onClose });

  const header = (label?: string) => (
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
            {v.phase === 'error' ? copy.grammarLoadError : 'Lesson not found.'}
          </Text>
          {v.phase === 'error' ? <ActionButton label={copy.grammarRetry} variant="filled" onPress={v.retry} /> : null}
          <ActionButton label={copy.grammarEmptyAction} variant="outline" onPress={onClose} />
        </View>
      </View>
    );
  }

  if (v.phase === 'teach') {
    const { item } = v;
    return (
      <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
        {header(`Teach · ${v.index + 1} of ${v.total}`)}
        <ScrollView contentContainerStyle={styles.body}>
          <Card style={styles.heroCard}>
            <Text {...arabicA11y} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.arabicHero, { color: j.ink }]}>
              {item.arabic}
            </Text>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.translit, { color: j.accent }]}>
              {item.transliteration}
            </Text>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.meaning, { color: j.ink }]}>
              {item.meaning}
            </Text>
            {item.root ? (
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.rootText, { color: j.muted }]}>
                {`Root: ${item.root}`}
              </Text>
            ) : null}
            <PlayLessonAyahButton
              chapter={v.lesson.apply.chapter}
              verseKey={v.lesson.apply.verseKey}
              label={v.lesson.apply.caption}
            />
          </Card>

          <Card style={styles.sectionCard}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.smallLabel, { color: j.accent }]}>
              Word Breakdown
            </Text>
            <View style={styles.segmentRow}>
              {item.segments.map((seg, i) => (
                <View key={i} style={[styles.segmentChip, { borderColor: j.outline, backgroundColor: j.bg }]}>
                  <Text {...arabicA11y} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.segmentArabic, { color: j.ink }]}>
                    {seg.arabic}
                  </Text>
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.segmentRole, { color: j.accent }]}>
                    {seg.role}
                  </Text>
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.segmentGloss, { color: j.soft }]}>
                    {seg.gloss}
                  </Text>
                </View>
              ))}
            </View>
            <MixedText maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.ink }]}>
              {item.grammarNote}
            </MixedText>
          </Card>

          {item.root && item.rootSiblings && item.rootSiblings.length > 0 ? (
            <Card style={styles.sectionCard}>
              <View style={styles.shajarahHeader}>
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.smallLabel, { color: j.accent }]}>
                  Root Family (Shajarah)
                </Text>
                {item.rootOccurrences ? (
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.rootText, { color: j.soft }]}>
                    {`${item.rootOccurrences.toLocaleString()}× in Quran`}
                  </Text>
                ) : null}
              </View>
              <View style={[styles.rootTrunkBadge, { borderColor: j.accent, backgroundColor: j.goldFaint }]}>
                <Text {...arabicA11y} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.rootTrunkText, { color: j.ink }]}>
                  {item.root}
                </Text>
              </View>
              <View style={styles.siblingGrid}>
                {item.rootSiblings.map((sib, i) => (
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
                        {sib.known ? 'Known' : 'Upcoming'}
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
        <View style={[styles.footer, { paddingBottom: insets.bottom + 14, borderTopColor: j.cardBorder }]}>
          <View style={styles.footerRow}>
            {v.canPrev ? (
              <View style={styles.slot}>
                <ActionButton label="Back" variant="outline" onPress={v.prev} />
              </View>
            ) : null}
            <View style={styles.slot}>
              <ActionButton label={v.index + 1 < v.total ? 'Next word' : 'Start practice'} variant="filled" tone="teal" onPress={v.next} />
            </View>
          </View>
        </View>
      </View>
    );
  }

  if (v.phase === 'practice') {
    const { item, feedback } = v;
    return (
      <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
        {header(`Practice · ${v.index + 1} of ${v.total}`)}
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
                  disabled={opt.locked}
                  onPress={() => v.pick(i)}
                  style={[styles.option, { borderColor: border, backgroundColor: bg, opacity: opt.mark === 'tried' ? 0.45 : 1 }]}
                >
                  <MixedText maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.optionText, { color: ink }]}>
                    {opt.label}
                  </MixedText>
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
                <ActionButton label={copy.grammarTryAgain} variant="outline" onPress={v.retry} />
              </View>
            ) : null}
            <View style={styles.slot}>
              <ActionButton
                label={v.index + 1 < v.total ? copy.grammarNextQuestion : 'Apply in an Ayah'}
                variant={v.canAdvance ? 'filled' : 'outline'}
                tone={v.canAdvance ? 'teal' : undefined}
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
        {header(`Apply · ${v.apply.caption}`)}
        <ScrollView contentContainerStyle={styles.body}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.prompt, { color: j.ink }]}>
            Tap any word to check its meaning
          </Text>
          <Card style={[styles.sectionCard, { borderColor: j.accent, borderWidth: 1.5 }]}>
            <View style={styles.ayahWords}>
              {v.apply.words.map((w, i) => {
                const active = v.selectedWordIndex === i;
                return (
                  <Pressable
                    key={i}
                    accessibilityRole="button"
                    accessibilityLabel={w.arabic}
                    onPress={() => v.selectWord(i)}
                    style={[
                      styles.wordBtn,
                      {
                        borderColor: active ? j.accent : w.known ? j.outline : j.gold,
                        backgroundColor: active ? j.goldFaint : 'transparent',
                      },
                    ]}
                  >
                    <Text {...arabicA11y} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.wordArabic, { color: j.ink }]}>
                      {w.arabic}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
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
              {selected.root ? (
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.rootText, { color: j.muted }]}>
                  {`Root: ${selected.root} · ${selected.known ? 'Learned in this lesson' : 'Preview word (+1)'}`}
                </Text>
              ) : null}
            </Card>
          ) : null}
          {v.completeError ? (
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.error }]}>
              {v.completeError}
            </Text>
          ) : null}
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: insets.bottom + 14, borderTopColor: j.cardBorder }]}>
          <ActionButton
            label={v.completing ? 'Saving…' : 'Complete lesson'}
            variant="filled"
            tone="teal"
            disabled={v.completing}
            onPress={v.complete}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
      {header('Lesson complete')}
      <ScrollView contentContainerStyle={styles.body}>
        <View style={{ alignItems: 'center', gap: 10, paddingVertical: 8 }}>
          <EightPointStar size={64} color={j.accent} />
          <Text {...arabicA11y} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.arabicHero, { color: j.ink }]}>
            {v.lesson.arabicTitle}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.prompt, { color: j.ink, textAlign: 'center' }]}>
            {`Completed: ${v.lesson.title}`}
          </Text>
        </View>

        <Card style={[styles.sectionCard, { borderColor: j.accent, borderWidth: 1.5 }]}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.smallLabel, { color: j.accent }]}>
            What Changed
          </Text>
          <View style={styles.impactRow}>
            <View style={styles.impactStat}>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.impactNumber, { color: j.ink }]}>
                {`+${v.impact.corpusOccurrences.toLocaleString()}`}
              </Text>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.segmentGloss, { color: j.soft }]}>
                Quranic occurrences unlocked
              </Text>
            </View>
            <View style={styles.impactStat}>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.impactNumber, { color: j.accent }]}>
                {`New → Learning`}
              </Text>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.segmentGloss, { color: j.soft }]}>
                {`${v.impact.itemsEnrolled || v.lesson.teach.length} items enrolled in FSRS review`}
              </Text>
            </View>
          </View>
          {v.impact.rootsUnlocked.length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {v.impact.rootsUnlocked.map((r) => (
                <View key={r} style={[styles.rootChip, { borderColor: j.outline, backgroundColor: j.goldFaint }]}>
                  <Text {...arabicA11y} maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ fontFamily: 'AmiriQuran', fontSize: 18, color: j.ink }}>
                    {r}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </Card>

        {v.lesson.unlockedAyahs && v.lesson.unlockedAyahs.length > 0 ? (
          <View style={{ width: '100%', gap: 8 }}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.smallLabel, { color: j.accent }]}>
              Unlocked in Reader (i+1)
            </Text>
            {v.lesson.unlockedAyahs.map((a) => (
              <Pressable
                key={a.verseKey}
                accessibilityRole="button"
                onPress={() => router.push(`/reader/${a.chapter}?verse=${a.verse}`)}
              >
                <Card style={{ padding: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ fontFamily: 'Inter-SemiBold', fontSize: 15, color: j.ink }}>
                    {a.caption}
                  </Text>
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ fontFamily: 'Inter-Medium', fontSize: 13, color: j.accent }}>
                    {`${a.knownPercent}% known · Open`}
                  </Text>
                </Card>
              </Pressable>
            ))}
          </View>
        ) : null}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + 14, borderTopColor: j.cardBorder }]}>
        <ActionButton label="Back to Practice" variant="filled" tone="teal" onPress={v.finish} />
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
  arabicHero: { fontFamily: 'AmiriQuran', fontSize: 38, lineHeight: 68, writingDirection: 'rtl', textAlign: 'center' },
  translit: { fontFamily: 'Inter-Medium', fontSize: 14 },
  meaning: { fontFamily: 'CrimsonPro-SemiBold', fontSize: 21 },
  rootText: { fontFamily: 'Inter-Regular', fontSize: 13 },
  smallLabel: { fontFamily: 'Inter-SemiBold', fontSize: 13, letterSpacing: 0.6, textTransform: 'uppercase' },
  segmentRow: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 10 },
  segmentChip: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center', gap: 2, minWidth: 88 },
  segmentArabic: { fontFamily: 'AmiriQuran', fontSize: 24, lineHeight: 40, writingDirection: 'rtl' },
  segmentRole: { fontFamily: 'Inter-SemiBold', fontSize: 11, textTransform: 'uppercase' },
  segmentGloss: { fontFamily: 'Inter-Regular', fontSize: 13 },
  note: { fontFamily: 'CrimsonPro-Regular', fontSize: 17, lineHeight: 25 },
  prompt: { fontFamily: 'CrimsonPro-SemiBold', fontSize: 22, lineHeight: 29 },
  options: { gap: 10 },
  option: { minHeight: 54, borderRadius: 14, borderWidth: 1.5, paddingHorizontal: 16, paddingVertical: 10, justifyContent: 'center', alignItems: 'center' },
  optionText: { fontFamily: 'Inter-Regular', fontSize: 16, textAlign: 'center' },
  ayahWords: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 },
  wordBtn: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6 },
  wordArabic: { fontFamily: 'AmiriQuran', fontSize: 28, lineHeight: 48, writingDirection: 'rtl' },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 20, paddingTop: 12 },
  footerRow: { flexDirection: 'row', gap: 12 },
  slot: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24, gap: 16 },
  centerText: { fontFamily: 'CrimsonPro-Regular', fontSize: 18, lineHeight: 26, textAlign: 'center' },
  shajarahHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rootTrunkBadge: { alignSelf: 'center', borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 18, paddingVertical: 6 },
  rootTrunkText: { fontFamily: 'AmiriQuran', fontSize: 28, lineHeight: 46, writingDirection: 'rtl' },
  siblingGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  siblingCard: { flexBasis: '47%', flexGrow: 1, borderWidth: 1, borderRadius: 12, padding: 10, gap: 4 },
  siblingTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  siblingBadge: { fontFamily: 'Inter-SemiBold', fontSize: 11, textTransform: 'uppercase' },
  impactRow: { gap: 12 },
  impactStat: { gap: 2 },
  impactNumber: { fontFamily: 'CrimsonPro-SemiBold', fontSize: 24, lineHeight: 30 },
  rootChip: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 4 },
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
