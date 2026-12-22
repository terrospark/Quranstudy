import { copy } from '../copy';
import { currentLanguage, t } from '../i18n/store';
import { ApiError, GENERIC_MESSAGE, OFFLINE_MESSAGE } from './errors';

/**
 * What to show for a failure. The server and the API client write their messages in English, so a
 * Learner who reads another language gets the same news in theirs: no connection, sign in again, or
 * `fallback` (what could not be done) in place of an English sentence they cannot read.
 * English readers keep the exact message.
 */
export function errorText(error: unknown, fallback?: string): string {
  const general = fallback ?? t('errors.generic');
  if (!(error instanceof Error) || !error.message) return general;
  if (error instanceof ApiError || error.message === GENERIC_MESSAGE || error.message === OFFLINE_MESSAGE) {
    if (currentLanguage().split('-')[0] === 'en') return error.message;
    const code = error instanceof ApiError ? error.code : undefined;
    if (code === 'offline' || error.message === OFFLINE_MESSAGE) return copy.offlineMessage;
    if (code === 'no_learner') return t('errors.noLearner');
    if (error instanceof ApiError && error.status === 401) return t('errors.signInAgain');
    return general;
  }
  // Any other Error may already carry a line of ours (`new Error(copy.…)`).
  return error.message;
}
