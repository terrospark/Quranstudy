import { useActiveLearnerId } from '../../../api/queries';
import { useSendAnswers } from './useTodayRound';

/** Mounted once at the app root, so an answer given offline is sent from whichever screen is open. Draws nothing. */
export function AnswerSender() {
  useSendAnswers(useActiveLearnerId());
  return null;
}
