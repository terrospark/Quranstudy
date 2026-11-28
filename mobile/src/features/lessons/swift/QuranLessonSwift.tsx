import { Button, HStack, Image, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityLabel,
  accessibilityValue,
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
import { SwiftButton, SwiftCard, SwiftIconButton, SwiftLoading, SwiftPage, SwiftRNHostView, swiftFont } from '../../../ui/swift';
import { HostedArabic, SwiftMessage } from '../../grammar/swift/shared';
import { useReaderSettings } from '../../reader/readerSettings';
import { useNowPlayingMeta } from '../../reader/useNowPlayingMeta';
import { LessonAyahWords, LessonProgress, lessonStep } from '../LessonParts';
import { useLessonSession } from '../useLessonSession';

function SwiftPlayAyahButton({ chapter, verseKey, label }: { chapter: number; verseKey: string; label: string }) {
  const reciterId = useReaderSettings((s) => s.reciterId);
  const reciterKind = useReaderSettings((s) => s.reciterKind);
  const reciterSource = useReaderSettings((s) => s.reciterSource);
  const { data: ayahs } = useRecitation(reciterId, chapter, reciterKind, reciterSource);
  const meta = useNowPlayingMeta(chapter);
  const playing = usePlayer((s) => s.chapter === chapter && s.verseKey === verseKey && s.playing);
  if (!ayahs) return null;
  return (
    <SwiftButton
      label={playing ? copy.lessonPause : copy.lessonListen(label)}
      variant="tinted"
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
          text={v.phase === 'error' ? copy.grammarLoadError : copy.lessonNotFound}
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
        middle={<Text modifiers={[swiftFont('uiSemiBold', 14), foregroundStyle(j.soft)]}>{copy.lessonTeachStep(v.index + 1, v.total)}</Text>}
        footer={
          <HStack spacing={12}>
            {v.canPrev ? <SwiftButton label={copy.readerBack} variant="tinted" onPress={v.prev} /> : null}
            <SwiftButton label={v.index + 1 < v.total ? copy.lessonNextWord : copy.lessonStartPractice} variant="filled" onPress={v.next} />
          </HStack>
        }
      >
        <SwiftRNHostView>
          <LessonProgress {...lessonStep(v)} />
        </SwiftRNHostView>
        <SwiftCard>
          <VStack spacing={8} modifiers={[frame({ maxWidth: Infinity })]}>
            <HostedArabic text={item.arabic} size={36} />
            <Text modifiers={[swiftFont('uiMedium', 14), foregroundStyle(j.accent), multilineTextAlignment('center')]}>{item.transliteration}</Text>
            <Text modifiers={[swiftFont('uiSemiBold', 21), foregroundStyle(j.ink), multilineTextAlignment('center')]}>{item.meaning}</Text>
            <SwiftPlayAyahButton chapter={v.lesson.apply.chapter} verseKey={v.lesson.apply.verseKey} label={v.lesson.apply.caption} />
          </VStack>
        </SwiftCard>
        <SwiftCard>
          <VStack alignment="leading" spacing={10}>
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
        {item.root ? (
          <SwiftCard>
            <VStack alignment="leading" spacing={10}>
              <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(j.goldText)]}>{copy.lessonRoot}</Text>
              <HostedArabic text={item.root} size={28} />
              {item.rootOccurrences ? (
                <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{copy.lessonRootOccurs(item.rootOccurrences)}</Text>
              ) : null}
              {(item.rootSiblings ?? []).map((sib, i) => (
                <HStack key={i} spacing={10}>
                  <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>{sib.lemma}</Text>
                  <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{sib.meaning}</Text>
                  <Spacer />
                  <Text modifiers={[swiftFont('uiSemiBold', 11), foregroundStyle(sib.known ? j.accent : j.muted)]}>
                    {sib.known ? copy.lessonKnown : copy.lessonUpcoming}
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
        middle={<Text modifiers={[swiftFont('uiSemiBold', 14), foregroundStyle(j.soft)]}>{copy.lessonPracticeStep(v.index + 1, v.total)}</Text>}
        footer={
          <HStack spacing={12}>
            {v.canRetry ? <SwiftButton label={copy.grammarTryAgain} variant="tinted" onPress={v.retry} /> : null}
            <SwiftButton
              label={v.index + 1 < v.total ? copy.grammarNextQuestion : copy.lessonReadInAyah}
              variant={v.canAdvance ? 'filled' : 'outlined'}
             
              disabled={!v.canAdvance}
              onPress={v.next}
            />
          </HStack>
        }
      >
        <SwiftRNHostView>
          <LessonProgress {...lessonStep(v)} />
        </SwiftRNHostView>
        <Text modifiers={[swiftFont('uiSemiBold', 22), foregroundStyle(j.ink)]}>{v.prompt}</Text>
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
                  ...(opt.mark === 'right'
                    ? [accessibilityValue(copy.quizCorrect)]
                    : opt.mark === 'wrong'
                      ? [accessibilityValue(copy.quizIncorrect)]
                      : []),
                  ...(opt.mark === 'tried' ? [opacity(0.45)] : []),
                ]}
              >
                <HStack spacing={8}>
                  {opt.mark === 'right' || opt.mark === 'wrong' ? (
                    <Image systemName={opt.mark === 'right' ? 'checkmark' : 'xmark'} size={15} color={ink} />
                  ) : null}
                  <Text modifiers={[swiftFont('uiMedium', 16), foregroundStyle(ink), frame({ maxWidth: Infinity })]}>{opt.label}</Text>
                </HStack>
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
        middle={<Text modifiers={[swiftFont('uiSemiBold', 14), foregroundStyle(j.soft)]}>{copy.lessonReadStep}</Text>}
        footer={
          <SwiftButton
            label={v.completing ? copy.lessonSaving : copy.lessonComplete}
            variant="filled"
           
            disabled={v.completing}
            onPress={v.complete}
          />
        }
      >
        <SwiftRNHostView>
          <LessonProgress {...lessonStep(v)} />
        </SwiftRNHostView>
        <Text modifiers={[swiftFont('uiSemiBold', 20), foregroundStyle(j.ink)]}>{copy.lessonReadBody(v.apply.caption)}</Text>
        <SwiftCard>
          <VStack spacing={12}>
            <SwiftRNHostView>
              <LessonAyahWords words={v.apply.words} selected={v.selectedWordIndex} onSelect={v.selectWord} />
            </SwiftRNHostView>
            <Text modifiers={[swiftFont('reading', 16, v.apply.translation), foregroundStyle(j.soft)]}>{v.apply.translation}</Text>
            <SwiftPlayAyahButton chapter={v.apply.chapter} verseKey={v.apply.verseKey} label={v.apply.caption} />
          </VStack>
        </SwiftCard>
        {selected ? (
          <SwiftCard>
            <VStack alignment="leading" spacing={4}>
              <Text modifiers={[swiftFont('uiSemiBold', 20), foregroundStyle(j.ink)]}>{selected.gloss}</Text>
              <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(selected.known ? j.goldText : j.soft)]}>
                {selected.known ? copy.lessonLearnedHere : copy.lessonPreviewWord}
              </Text>
              {selected.root ? (
                <HStack spacing={8}>
                  <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>{copy.lessonRoot}</Text>
                  <Text modifiers={[swiftFont('uiSemiBold', 15), foregroundStyle(j.ink)]}>{selected.root}</Text>
                </HStack>
              ) : null}
            </VStack>
          </SwiftCard>
        ) : null}
        {v.completeError ? <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.error)]}>{v.completeError}</Text> : null}
      </SwiftPage>
    );
  }

  const opened = v.lesson.unlockedAyahs ?? [];
  const first = opened[0];

  return (
    <SwiftPage
      leading={leading}
      middle={<Text modifiers={[swiftFont('uiSemiBold', 14), foregroundStyle(j.soft)]}>{copy.lessonCompleteTitle}</Text>}
      footer={
        <VStack spacing={10}>
          {first ? (
            <SwiftButton
              label={copy.readSurah(first.caption)}
              variant="filled"
              onPress={() => router.push(`/reader/${first.chapter}?verse=${first.verse}`)}
            />
          ) : null}
          <SwiftButton label={copy.backToLessons} variant={first ? 'tinted' : 'filled'} onPress={v.finish} />
        </VStack>
      }
    >
      <SwiftCard>
        <VStack spacing={8} modifiers={[frame({ maxWidth: Infinity })]}>
          <HostedArabic text={v.lesson.arabicTitle} size={32} />
          <Text
            modifiers={[
              swiftFont('uiSemiBold', 22),
              foregroundStyle(j.ink),
              multilineTextAlignment('center'),
              accessibilityAddTraits(['isHeader']),
            ]}
          >
            {v.lesson.title}
          </Text>
          {v.place ? (
            <Text modifiers={[swiftFont('uiMedium', 15), foregroundStyle(j.soft), multilineTextAlignment('center')]}>
              {copy.lessonCompletePlace(v.place.n, v.place.total, v.place.stage)}
            </Text>
          ) : null}
        </VStack>
      </SwiftCard>
      {v.itemsAdded !== null || v.occurrences !== null ? (
        <SwiftCard>
          <VStack alignment="leading" spacing={8}>
            {v.itemsAdded !== null ? (
              <Text modifiers={[swiftFont('uiMedium', 16), foregroundStyle(j.ink)]}>{copy.lessonItemsAdded(v.itemsAdded)}</Text>
            ) : null}
            {v.occurrences !== null ? (
              <Text modifiers={[swiftFont('uiMedium', 16), foregroundStyle(j.goldText)]}>
                {copy.lessonOccurrences(v.occurrences)}
              </Text>
            ) : null}
          </VStack>
        </SwiftCard>
      ) : null}
      {opened.length > 0 ? (
        <SwiftCard>
          <VStack alignment="leading" spacing={8}>
            <Text modifiers={[swiftFont('uiMedium', 16), foregroundStyle(j.ink)]}>{copy.lessonAyatOpen(opened.length)}</Text>
            {opened.map((a) => (
              <Text key={a.verseKey} modifiers={[swiftFont('ui', 15), foregroundStyle(j.soft)]}>
                {a.caption}
              </Text>
            ))}
          </VStack>
        </SwiftCard>
      ) : null}
    </SwiftPage>
  );
}
