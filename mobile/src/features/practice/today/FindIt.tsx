import { useState } from 'react';
import type { Word } from '../../../api/types';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { ActionButton } from '../../../ui/primitives/ActionButton';
import { MushafAyah, type WordFrame } from '../../teacher/MushafAyah';
import { Ask, AyahPage, GameFooter, play, type GameProps } from './GameParts';
import { isLong, meaningOf, rightPlaces, windowAround } from './round';

interface Props extends GameProps {
  again?: boolean;
  /** Answered before the app was closed: the answer is shown, not asked again. */
  answered: boolean;
  onAnswer: (correct: boolean) => void;
  /** A word this round has still to ask: a wrong tap must not tell its meaning. */
  secret: (word: Word) => boolean;
}

/** A real ayah and a meaning: tap the word that has it. A wrong tap says what that word means. */
export function useFindIt({ verse, word, again, answered, onAnswer, onNext, secret }: Props) {
  const [picked, setPicked] = useState<Word | null>(null);
  const [whole, setWhole] = useState(false);
  const long = isLong(verse.words);
  const words = long && !whole ? windowAround(verse.words, word.location) : verse.words;
  const right = rightPlaces(verse.words, word.location);
  const shown = answered || !!picked;
  const meaning = meaningOf(word);

  const press = (w: Word) => {
    if (w.charType !== 'word') return;
    if (shown) {
      play(w);
      return;
    }
    const correct = right.includes(w.location);
    void (correct ? haptics.success() : haptics.warn());
    setPicked(w);
    onAnswer(correct);
  };

  const missed = picked && !right.includes(picked.location) ? picked : null;
  // The word asked for is lit, and the tapped one when it was as right.
  const lit = picked && !missed ? [...new Set([word.location, picked.location])] : [word.location];
  const frames: Record<string, WordFrame> = missed ? { [missed.location]: 'missed' } : {};
  const said = !shown ? null : missed && meaningOf(missed) && !secret(missed) ? copy.todayWrong(meaningOf(missed), meaning) : picked && !missed ? copy.todayRight(meaning) : copy.todayLit(meaning);

  return {
    body: (
      <>
        <Ask meaning={meaning} again={again}>{copy.todayFindAsk}</Ask>
        <AyahPage verseKey={verse.verseKey}>
          <MushafAyah verse={{ ...verse, words }} marked={shown ? lit : []} frames={frames} size={34} onWordPress={press} />
          {long && !whole ? <ActionButton label={copy.todayWhole} variant="plain" onPress={() => setWhole(true)} /> : null}
        </AyahPage>
      </>
    ),
    footer: <GameFooter said={said} word={word} ready={shown} onNext={onNext} />,
  };
}
