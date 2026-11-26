import { Button, HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonBorderShape,
  buttonStyle,
  foregroundStyle,
  frame,
  multilineTextAlignment,
  opacity,
  padding,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { router } from 'expo-router';
import { copy } from '../../../copy';
import { useRecitation } from '../../../api/queries';
import { usePlayer } from '../../../audio/player';
import { useJariya } from '../../../theme/theme';
import { SwiftButton, SwiftCard, SwiftIconButton, SwiftLoading, SwiftPage, swiftFont, tappable } from '../../../ui/swift';
import { HostedArabic, SwiftMessage } from '../../grammar/swift/shared';
import { useReaderSettings } from '../../reader/readerSettings';
import { useNowPlayingMeta } from '../../reader/useNowPlayingMeta';
import { useLessonSession } from '../useLessonSession';

function SwiftPlayAyahButton({ chapter, verseKey }: { chapter: number; verseKey: string }) {
  const reciterId = useReaderSettings((s) => s.reciterId);
  const reciterKind = useReaderSettings((s) => s.reciterKind);
  const reciterSource = useReaderSettings((s) => s.reciterSource);
  const { data: ayahs } = useRecitation(reciterId, chapter, reciterKind, reciterSource);
  const meta = useNowPlayingMeta(chapter);
  const playing = usePlayer((s) => s.chapter === chapter && s.verseKey === verseKey && s.playing);
  if (!ayahs) return null;
  return (
    <SwiftButton
      label={playing ? 'Pause recitation' : `Listen (${verseKey})`}
      variant="outlined"
      fill={false}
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
    />
  );
}

export function QuranLessonSwift({ lessonId, onClose }: { lessonId: string; onClose: () => void }) {
  const j = useJariya();
  const v = useLessonSession({ lessonId, onDone: onClose });

  const leading = <SwiftIconButton hitArea systemImage="xmark" label={copy.readerClose} color={j.ink} onPress={onClose} />;

  if (v.phase === 'loading') {
    return (
      <SwiftPage leading={leading}>
        <VStack modifiers={[frame({ maxWidth: Infinity }), padding({ top: 48 })]}>
          <SwiftLoading label={copy.grammarLoading} />
        </VStack>
      </SwiftPage>
    );
  }
  if (v.phase === 'error' || v.phase === 'notfound') {
    return (
      <SwiftPage leading={leading}>
        <SwiftMessage
          text={v.phase === 'error' ? copy.grammarLoadError : 'Lesson not found.'}
          action={v.phase === 'error' ? copy.grammarRetry : copy.grammarEmptyAction}
          onAction={v.phase === 'error' ? v.retry : onClose}
        />
      </SwiftPage>
    );
  }
  if (v.phase === 'teach') {
    const { item } = v;
    return (
      <SwiftPage
        leading={leading}
        middle={<Text modifiers={[swiftFont('uiSemiBold', 14), foregroundStyle(j.soft)]}>{`Teach · ${v.index + 1} of ${v.total}`}</Text>}
        footer={
          <HStack spacing={12}>
            {v.canPrev ? <SwiftButton label="Back" variant="outlined" onPress={v.prev} /> : null}
            <SwiftButton label={v.index + 1 < v.total ? 'Next word' : 'Start practice'} variant="filled" tone="teal" onPress={v.next} />
          </HStack>
        }
      >
        <SwiftCard>
          <VStack spacing={8} modifiers={[frame({ maxWidth: Infinity })]}>
            <HostedArabic text={item.arabic} size={36} />
            <Text modifiers={[swiftFont('uiMedium', 14), foregroundStyle(j.accent), multilineTextAlignment('center')]}>{item.transliteration}</Text>
            <Text modifiers={[swiftFont('readingBold', 21), foregroundStyle(j.ink), multilineTextAlignment('center')]}>{item.meaning}</Text>
            {item.root ? <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>{`Root: ${item.root}`}</Text> : null}
            <SwiftPlayAyahButton chapter={v.lesson.apply.chapter} verseKey={v.lesson.apply.verseKey} />
          </VStack>
        </SwiftCard>
        <SwiftCard>
          <VStack alignment="leading" spacing={10}>
            <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(j.accent)]}>WORD BREAKDOWN</Text>
            {item.segments.map((seg, i) => (
              <HStack key={i} spacing={10}>
                <Text modifiers={[swiftFont('uiSemiBold', 14), foregroundStyle(j.ink)]}>{seg.arabic}</Text>
                <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.accent)]}>{seg.role}</Text>
                <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{seg.gloss}</Text>
              </HStack>
            ))}
            <Text modifiers={[swiftFont('reading', 17, item.grammarNote), foregroundStyle(j.ink)]}>{item.grammarNote}</Text>
          </VStack>
        </SwiftCard>
        {item.root && item.rootSiblings && item.rootSiblings.length > 0 ? (
          <SwiftCard>
            <VStack alignment="leading" spacing={10}>
              <HStack>
                <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(j.accent)]}>ROOT FAMILY (SHAJARAH)</Text>
                <Spacer />
                {item.rootOccurrences ? (
                  <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>
                    {`${item.rootOccurrences.toLocaleString()}× in Quran`}
                  </Text>
                ) : null}
              </HStack>
              <HostedArabic text={item.root} size={28} />
              {item.rootSiblings.map((sib, i) => (
                <HStack key={i} spacing={10}>
                  <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>{sib.lemma}</Text>
                  <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{sib.meaning}</Text>
                  <Spacer />
                  <Text modifiers={[swiftFont('uiSemiBold', 11), foregroundStyle(sib.known ? j.accent : j.muted)]}>
                    {sib.known ? 'KNOWN' : 'UPCOMING'}
                  </Text>
                </HStack>
              ))}
            </VStack>
          </SwiftCard>
        ) : null}
      </SwiftPage>
    );
  }
  if (v.phase === 'practice') {
    const { item, feedback } = v;
    return (
      <SwiftPage
        leading={leading}
        middle={<Text modifiers={[swiftFont('uiSemiBold', 14), foregroundStyle(j.soft)]}>{`Practice · ${v.index + 1} of ${v.total}`}</Text>}
        footer={
          <HStack spacing={12}>
            {v.canRetry ? <SwiftButton label={copy.grammarTryAgain} variant="outlined" onPress={v.retry} /> : null}
            <SwiftButton
              label={v.index + 1 < v.total ? copy.grammarNextQuestion : 'Apply in an Ayah'}
              variant={v.canAdvance ? 'filled' : 'outlined'}
              tone="teal"
              disabled={!v.canAdvance}
              onPress={v.next}
            />
          </HStack>
        }
      >
        <Text modifiers={[swiftFont('readingBold', 22), foregroundStyle(j.ink)]}>{v.prompt}</Text>
        <SwiftCard>
          <HostedArabic text={item.arabic} size={34} />
        </SwiftCard>
        <VStack spacing={10} modifiers={[frame({ maxWidth: Infinity })]}>
          {v.options.map((opt, i) => {
            const ink = opt.mark === 'right' ? j.buttonInk : opt.mark === 'wrong' ? j.error : opt.mark === 'tried' ? j.muted : j.ink;
            return (
              <Button
                key={i}
                onPress={() => {
                  if (!opt.locked) v.pick(i);
                }}
                modifiers={[
                  buttonStyle(opt.mark === 'right' ? 'borderedProminent' : 'bordered'),
                  buttonBorderShape('roundedRectangle'),
                  tint(opt.mark === 'right' ? j.chipOn : opt.mark === 'wrong' ? j.error : j.ink),
                  accessibilityLabel(opt.label),
                  ...(opt.mark === 'tried' ? [opacity(0.45)] : []),
                ]}
              >
                <Text modifiers={[swiftFont('uiMedium', 16), foregroundStyle(ink), frame({ maxWidth: Infinity })]}>{opt.label}</Text>
              </Button>
            );
          })}
        </VStack>
        {feedback.tone !== 'idle' ? (
          <SwiftCard>
            <VStack alignment="leading" spacing={6}>
              <Text
                modifiers={[
                  swiftFont('uiSemiBold', 14),
                  foregroundStyle(feedback.tone === 'right' ? j.chipOn : feedback.tone === 'revealed' ? j.accent : j.error),
                ]}
              >
                {feedback.status}
              </Text>
              <Text modifiers={[swiftFont('reading', 17, feedback.body), foregroundStyle(j.ink)]}>{feedback.body}</Text>
            </VStack>
          </SwiftCard>
        ) : null}
      </SwiftPage>
    );
  }
  if (v.phase === 'apply') {
    const selected = v.selectedWordIndex !== null ? v.apply.words[v.selectedWordIndex] : null;
    return (
      <SwiftPage
        leading={leading}
        middle={<Text modifiers={[swiftFont('uiSemiBold', 14), foregroundStyle(j.soft)]}>{`Apply · ${v.apply.caption}`}</Text>}
        footer={
          <SwiftButton
            label={v.completing ? 'Saving…' : 'Complete lesson'}
            variant="filled"
            tone="teal"
            disabled={v.completing}
            onPress={v.complete}
          />
        }
      >
        <Text modifiers={[swiftFont('readingBold', 20), foregroundStyle(j.ink)]}>Tap any word to check its meaning</Text>
        <SwiftCard>
          <VStack spacing={12}>
            <HStack spacing={8}>
              {v.apply.words.map((w, i) => (
                <Button
                  key={i}
                  onPress={() => v.selectWord(i)}
                  modifiers={[
                    buttonStyle(v.selectedWordIndex === i ? 'borderedProminent' : 'bordered'),
                    tint(w.known ? j.accent : j.gold),
                  ]}
                >
                  <Text modifiers={[swiftFont('uiMedium', 18), foregroundStyle(v.selectedWordIndex === i ? j.buttonInk : j.ink)]}>
                    {w.arabic}
                  </Text>
                </Button>
              ))}
            </HStack>
            <Text modifiers={[swiftFont('reading', 16, v.apply.translation), foregroundStyle(j.soft)]}>{v.apply.translation}</Text>
            <SwiftPlayAyahButton chapter={v.apply.chapter} verseKey={v.apply.verseKey} />
          </VStack>
        </SwiftCard>
        {selected ? (
          <SwiftCard>
            <VStack alignment="leading" spacing={4}>
              <Text modifiers={[swiftFont('readingBold', 20), foregroundStyle(j.ink)]}>{selected.gloss}</Text>
              {selected.root ? <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>{`Root: ${selected.root}`}</Text> : null}
            </VStack>
          </SwiftCard>
        ) : null}
        {v.completeError ? <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.error)]}>{v.completeError}</Text> : null}
      </SwiftPage>
    );
  }

  return (
    <SwiftPage
      leading={leading}
      middle={<Text modifiers={[swiftFont('uiSemiBold', 14), foregroundStyle(j.soft)]}>Lesson complete</Text>}
      footer={<SwiftButton label="Back to Practice" variant="filled" tone="teal" onPress={v.finish} />}
    >
      <SwiftCard>
        <VStack spacing={8} modifiers={[frame({ maxWidth: Infinity })]}>
          <HostedArabic text={v.lesson.arabicTitle} size={32} />
          <Text modifiers={[swiftFont('readingBold', 22), foregroundStyle(j.ink), multilineTextAlignment('center')]}>
            {`Completed: ${v.lesson.title}`}
          </Text>
        </VStack>
      </SwiftCard>
      <SwiftCard>
        <VStack alignment="leading" spacing={10}>
          <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(j.accent)]}>WHAT CHANGED</Text>
          <Text modifiers={[swiftFont('readingBold', 24), foregroundStyle(j.ink)]}>
            {`+${v.impact.corpusOccurrences.toLocaleString()} Quranic occurrences unlocked`}
          </Text>
          <Text modifiers={[swiftFont('uiMedium', 15), foregroundStyle(j.accent)]}>
            {`New → Learning · ${v.impact.itemsEnrolled || v.lesson.teach.length} items enrolled in FSRS review`}
          </Text>
          {v.impact.rootsUnlocked.length > 0 ? (
            <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>
              {`Roots unlocked: ${v.impact.rootsUnlocked.join(' · ')}`}
            </Text>
          ) : null}
        </VStack>
      </SwiftCard>
      {v.lesson.unlockedAyahs && v.lesson.unlockedAyahs.length > 0 ? (
        <SwiftCard>
          <VStack alignment="leading" spacing={8}>
            <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(j.accent)]}>UNLOCKED IN READER (i+1)</Text>
            {v.lesson.unlockedAyahs.map((a) => (
              <HStack
                key={a.verseKey}
                modifiers={tappable(a.caption, () => router.push(`/reader/${a.chapter}?verse=${a.verse}`))}
              >
                <Text modifiers={[swiftFont('uiSemiBold', 15), foregroundStyle(j.ink)]}>{a.caption}</Text>
                <Spacer />
                <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.accent)]}>{`${a.knownPercent}% known · Open`}</Text>
              </HStack>
            ))}
          </VStack>
        </SwiftCard>
      ) : null}
    </SwiftPage>
  );
}
