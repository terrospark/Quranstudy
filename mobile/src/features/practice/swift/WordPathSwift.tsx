import { router } from 'expo-router';
import { Button, HStack, RNHostView, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityLabel,
  buttonBorderShape,
  buttonStyle,
  disabled as disabledModifier,
  foregroundStyle,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { useWindowDimensions, View } from 'react-native';
import { usePlayer } from '../../../audio/player';
import type { Word } from '../../../api/types';
import type { WordRating } from '../../../api/vocab';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { AccessibleText } from '../../../ui/AccessibleText';
import { useLayout } from '../../../ui/primitives/useLayout';
import {
  SwiftButton,
  SwiftCard,
  SwiftError,
  SwiftIconButton,
  SwiftLoading,
  SwiftPage,
  SwiftStepper,
  swiftFont,
} from '../../../ui/swift';
import { wordText } from '../../reader/script';
import { stageLabel, useWordPathSession, WORD_PATH_STAGES } from '../useWordPathSession';

const RATINGS: readonly { value: WordRating; label: string }[] = [
  { value: 'again', label: 'Again' },
  { value: 'hard', label: 'Hard' },
  { value: 'good', label: 'Good' },
  { value: 'easy', label: 'Easy' },
];

const stripMarkup = (value: string) =>
  value
    .replace(/<sup[^>]*>[\s\S]*?<\/sup>/g, '')
    .replace(/<[^>]+>/g, '')
    .trim();

/** Word Path content in native SwiftUI, sharing data and save transitions with the RN renderer. */
export function WordPathSwift() {
  const j = useJariya();
  const session = useWordPathSession();
  const item = session.selectedPathItem;
  const dueItem = session.currentDue;
  const translation = stripMarkup(session.verse?.translations[0]?.text ?? '');

  return (
    <SwiftPage
      testID="word-path-swift"
      leading={
        <SwiftIconButton
          hitArea
          systemImage="chevron.left"
          label={copy.readerBack}
          onPress={() => router.back()}
        />
      }
      middle={
        <Text modifiers={[swiftFont('display', 18), foregroundStyle(j.ink)]}>{copy.wordPathTitle}</Text>
      }
    >
      <HStack spacing={8}>
        <SwiftButton
          label="Word path"
          variant={session.mode === 'path' ? 'filled' : 'outlined'}
          fill={false}
          onPress={() => session.selectMode('path')}
        />
        <SwiftButton
          label={session.remainingDue > 0 ? `Review due · ${session.remainingDue}` : 'Review due'}
          variant={session.mode === 'review' ? 'filled' : 'outlined'}
          fill={false}
          onPress={() => session.selectMode('review')}
        />
      </HStack>

      {session.mode === 'path' ? (
        <PathContent session={session} item={item} translation={translation} />
      ) : (
        <ReviewContent session={session} item={dueItem} translation={translation} />
      )}
    </SwiftPage>
  );
}

function PathContent({
  session,
  item,
  translation,
}: {
  session: ReturnType<typeof useWordPathSession>;
  item: ReturnType<typeof useWordPathSession>['selectedPathItem'];
  translation: string;
}) {
  const j = useJariya();
  return (
    <>
      <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{copy.wordPathSubtitle}</Text>
      <Text modifiers={[swiftFont('uiSemiBold', 14), foregroundStyle(j.accent)]}>
        {`${session.newWordsRemainingToday} new words left today`}
      </Text>
      <SwiftStepper
        label="New words per day"
        value={session.newWordsPerDay}
        min={0}
        max={50}
        onChange={session.setNewWordsPerDay}
      />
      {session.settingError ? (
        <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.error)]}>
          Couldn’t update your daily word limit.
        </Text>
      ) : null}
      {session.newWordsRemainingToday === 0 ? (
        <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>
          Daily limit reached. Change the limit above or continue tomorrow.
        </Text>
      ) : null}
      <HStack spacing={8}>
        {WORD_PATH_STAGES.map((count) => {
          const status = session.stages.find((stage) => stage.count === count);
          const locked = !!status && !status.unlocked;
          return (
            <StageButton
              key={count}
              label={`${stageLabel(count)} · ${status ? `${Math.round(status.coverage * 100)}%` : '—'}${locked ? ' · Locked' : ''}`}
              selected={session.stage === count}
              disabled={locked}
              onPress={() => session.selectStage(count)}
            />
          );
        })}
      </HStack>
      {session.activeStageStatus?.completed ? (
        <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.accent)]}>This stage is complete.</Text>
      ) : null}
      {!session.activeStageStatus?.unlocked && session.activeStageStatus ? (
        <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>
          Teach every word in the previous stage to unlock this one.
        </Text>
      ) : null}

      {item ? (
        <SwiftCard>
          <HStack spacing={12} alignment="center">
            <ArabicText text={item.lemma} size={30} />
            <VStack alignment="leading" spacing={3}>
              <Text modifiers={[swiftFont('uiSemiBold', 17), foregroundStyle(j.ink)]}>{item.gloss}</Text>
              <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.muted)]}>{item.pos}</Text>
            </VStack>
          </HStack>
          <AyahExample
            words={session.verse?.words.filter((word) => word.charType === 'word') ?? []}
            targetLocation={item.example}
            translation={translation}
            verseKey={item.verseKey}
          />
          {session.versesLoading ? <SwiftLoading label="Loading" /> : null}
          {session.versesError ? (
            <SwiftError
              error={session.versesError}
              message={copy.errorVerses}
              onRetry={session.retryVerses}
            />
          ) : null}
          {session.word?.audioUrl ? (
            <SwiftButton
              label="Play example word"
              variant="outlined"
              systemImage="play.fill"
              onPress={() => void usePlayer.getState().playWord(session.word!.audioUrl!)}
            />
          ) : null}
          {session.rootLetters ? (
            <VStack alignment="leading" spacing={5}>
              <Text
                modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.soft)]}
              >{`Related forms · ${session.rootLetters}`}</Text>
              {session.root?.forms
                .filter((form) => form.lemma && form.lemma !== item.lemma)
                .slice(0, 6)
                .map((form) => (
                  <HStack key={`${form.lemma}-${form.formLabel}`} spacing={8}>
                    <ArabicText text={form.lemma!} size={18} />
                    <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>
                      {form.gloss ?? form.formLabel}
                    </Text>
                  </HStack>
                ))}
              {session.rootLoading ? <SwiftLoading label="Loading" /> : null}
            </VStack>
          ) : null}
          {session.startError ? (
            <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.error)]}>
              {session.startErrorCode === 'new_word_daily_cap_reached'
                ? 'Daily limit reached. Try again tomorrow or change the limit above.'
                : copy.errorPractice}
            </Text>
          ) : null}
          <SwiftButton
            label={
              session.startSuccess
                ? item.state === 'mastered'
                  ? 'Known'
                  : 'In your word path'
                : 'Start learning this word'
            }
            variant={session.startSuccess ? 'outlined' : 'filled'}
            disabled={
              session.startSuccess ||
              session.startPending ||
              !session.learnerId ||
              session.newWordsRemainingToday <= 0
            }
            onPress={session.startWord}
          />
        </SwiftCard>
      ) : null}

      <Text
        modifiers={[swiftFont('display', 19), foregroundStyle(j.ink)]}
      >{`${stageLabel(session.stage)} · ${session.pathTotal} words`}</Text>
      {session.pathError ? (
        <SwiftError error={session.pathError} message={copy.errorPractice} onRetry={session.retryPath} />
      ) : null}
      {session.pathLoading ? <SwiftLoading label="Loading" /> : null}
      {!session.pathLoading && !session.pathError && session.items.length === 0 ? (
        <Text modifiers={[swiftFont('ui', 15), foregroundStyle(j.soft)]}>
          {session.activeStageStatus?.unlocked
            ? 'No words are available in this stage yet.'
            : 'Complete the previous stage to unlock these words.'}
        </Text>
      ) : null}
      {session.items.map((word, index) => {
        const selected = item?.lemma === word.lemma;
        const groupStarts = index === 0 || session.items[index - 1]?.groupKey !== word.groupKey;
        return (
          <VStack key={word.lemma} alignment="leading" spacing={6}>
            {groupStarts ? (
              <Text modifiers={[swiftFont('uiSemiBold', 12), foregroundStyle(j.muted)]}>{word.groupKey}</Text>
            ) : null}
            <SwiftCard
              compact
              selected={selected}
              onPress={() => session.selectWord(word)}
              label={`${index + 1}. ${word.lemma}, ${word.gloss}, ${copy.wordOccurrencesLabel(word.occurrences)}`}
            >
              <HStack spacing={12} alignment="center">
                <Text modifiers={[swiftFont('uiMedium', 12), foregroundStyle(j.muted)]}>
                  {String(index + 1)}
                </Text>
                <VStack alignment="leading" spacing={3}>
                  <ArabicText text={word.lemma} size={20} />
                  <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{word.gloss}</Text>
                </VStack>
                <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.muted)]}>
                  {copy.wordOccurrences(word.occurrences)}
                </Text>
                {word.state !== 'new' ? (
                  <Text
                    modifiers={[
                      swiftFont('uiMedium', 11),
                      foregroundStyle(word.state === 'mastered' ? j.accent : j.soft),
                    ]}
                  >
                    {word.state === 'mastered' ? 'Known' : 'Learning'}
                  </Text>
                ) : null}
              </HStack>
            </SwiftCard>
          </VStack>
        );
      })}
      {session.hasMore ? (
        <SwiftButton label="Load more words" variant="outlined" onPress={session.loadMore} />
      ) : null}
    </>
  );
}

function ReviewContent({
  session,
  item,
  translation,
}: {
  session: ReturnType<typeof useWordPathSession>;
  item: ReturnType<typeof useWordPathSession>['currentDue'];
  translation: string;
}) {
  const j = useJariya();
  if (session.dueError)
    return <SwiftError error={session.dueError} message={copy.errorPractice} onRetry={session.retryDue} />;
  if (session.dueLoading) return <SwiftLoading label="Loading" />;
  if (!item) {
    return (
      <SwiftCard>
        <Text modifiers={[swiftFont('display', 20), foregroundStyle(j.ink)]}>All caught up</Text>
        <Text modifiers={[swiftFont('ui', 15), foregroundStyle(j.soft)]}>
          No word reviews are due right now.
        </Text>
      </SwiftCard>
    );
  }
  return (
    <SwiftCard>
      <Text
        modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.muted)]}
      >{`${session.remainingDue} due`}</Text>
      <ArabicText text={item.lemma} size={32} />
      {session.revealed ? (
        <>
          <Text modifiers={[swiftFont('uiSemiBold', 18), foregroundStyle(j.ink)]}>{item.gloss}</Text>
          <AyahExample
            words={session.verse?.words.filter((word) => word.charType === 'word') ?? []}
            targetLocation={item.example}
            translation={translation}
            verseKey={session.verse?.verseKey ?? ''}
          />
          {session.word?.audioUrl ? (
            <SwiftButton
              label="Play example word"
              variant="outlined"
              systemImage="play.fill"
              onPress={() => void usePlayer.getState().playWord(session.word!.audioUrl!)}
            />
          ) : null}
        </>
      ) : (
        <SwiftButton label="Reveal meaning" variant="outlined" onPress={session.reveal} />
      )}
      {session.versesLoading && session.revealed ? <SwiftLoading label="Loading" /> : null}
      {session.versesError && session.revealed ? (
        <SwiftError error={session.versesError} message={copy.errorVerses} onRetry={session.retryVerses} />
      ) : null}
      {session.saveError ? (
        <>
          <Text modifiers={[swiftFont('uiMedium', 14), foregroundStyle(j.error)]}>
            Couldn’t save this review. Your word has not advanced.
          </Text>
          <SwiftButton
            label="Retry save"
            variant="outlined"
            disabled={session.reviewPending}
            onPress={session.retryRate}
          />
        </>
      ) : session.revealed ? (
        <VStack spacing={8}>
          <HStack spacing={8}>
            {RATINGS.slice(0, 2).map((rating) => (
              <SwiftButton
                key={rating.value}
                label={`${rating.label} · ${item.nextIntervals[rating.value]}`}
                variant="outlined"
                disabled={session.reviewPending}
                onPress={() => void session.rate(rating.value)}
              />
            ))}
          </HStack>
          <HStack spacing={8}>
            {RATINGS.slice(2).map((rating) => (
              <SwiftButton
                key={rating.value}
                label={`${rating.label} · ${item.nextIntervals[rating.value]}`}
                variant={rating.value === 'good' ? 'filled' : 'outlined'}
                disabled={session.reviewPending}
                onPress={() => void session.rate(rating.value)}
              />
            ))}
          </HStack>
        </VStack>
      ) : null}
    </SwiftCard>
  );
}

function StageButton({
  label,
  selected,
  disabled,
  onPress,
}: {
  label: string;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const j = useJariya();
  const prominent = selected && !disabled;
  return (
    <Button
      onPress={disabled ? undefined : onPress}
      modifiers={[
        buttonStyle(prominent ? 'borderedProminent' : 'bordered'),
        buttonBorderShape('capsule'),
        tint(prominent ? j.chipOn : j.ink),
        disabledModifier(disabled),
        accessibilityLabel(label),
        ...(selected ? [accessibilityAddTraits(['isSelected'])] : []),
      ]}
    >
      <Text modifiers={[swiftFont('uiMedium', 12), foregroundStyle(prominent ? j.buttonInk : j.ink)]}>
        {label}
      </Text>
    </Button>
  );
}

function ArabicText({ text, size }: { text: string; size: number }) {
  const j = useJariya();
  return (
    <RNHostView matchContents>
      <View>
        <AccessibleText
          accessibilityLanguage="ar"
          style={{ fontFamily: 'AmiriQuran', fontSize: size, color: j.ink, writingDirection: 'rtl' }}
        >
          {text}
        </AccessibleText>
      </View>
    </RNHostView>
  );
}

const EXCERPT_RADIUS = 6;

function AyahExample({
  words,
  targetLocation,
  translation,
  verseKey,
}: {
  words: Word[];
  targetLocation: string;
  translation: string;
  verseKey: string;
}) {
  const j = useJariya();
  const { margin, columnWidth } = useLayout();
  // A fixed width: with a % width SwiftUI sizes the host to the whole unwrapped verse and the card overflows the screen.
  // A long verse would make this card taller than SwiftUI measures it and clip the buttons below: show a window around the word.
  const targetIndex = words.findIndex((word) => word.location === targetLocation);
  const from = targetIndex < 0 ? 0 : Math.max(0, targetIndex - EXCERPT_RADIUS);
  const to = targetIndex < 0 ? words.length : Math.min(words.length, targetIndex + EXCERPT_RADIUS + 1);
  const excerpt = words.slice(from, to);
  const textWidth = Math.max(160, Math.min(columnWidth, useWindowDimensions().width - 2 * margin) - 40);
  return (
    <VStack alignment="leading" spacing={7}>
      <RNHostView matchContents>
        <View style={{ width: textWidth }}>
          <AccessibleText
            accessibilityLanguage="ar"
            style={{
              fontFamily: 'AmiriQuran',
              fontSize: 24,
              lineHeight: 42,
              color: j.ink,
              textAlign: 'center',
              writingDirection: 'rtl',
            }}
          >
            {from > 0 ? '… ' : ''}
            {excerpt.map((word, index) => (
              <AccessibleText
                key={word.location}
                accessibilityLanguage="ar"
                style={
                  word.location === targetLocation
                    ? { color: j.accent, textDecorationLine: 'underline' }
                    : undefined
                }
              >
                {`${wordText(word, 'uthmani')}${index === excerpt.length - 1 ? '' : ' '}`}
              </AccessibleText>
            ))}
            {to < words.length ? ' …' : ''}
          </AccessibleText>
        </View>
      </RNHostView>
      {translation ? (
        <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{translation}</Text>
      ) : null}
      {verseKey ? (
        <Text modifiers={[swiftFont('uiMedium', 12), foregroundStyle(j.muted)]}>{verseKey}</Text>
      ) : null}
    </VStack>
  );
}
