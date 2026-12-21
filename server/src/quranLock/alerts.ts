// Pure helpers for the Quran Lock tamper alert email. No DB, no clock reads.

import type { Email } from '../email/mailer.js';

/** At most one tamper email per learner in this window. */
export const ALERT_EMAIL_INTERVAL_MS = 86_400_000;

export const ALERT_EMAIL_SUBJECT = 'Quran Lock may be off on your child’s phone';

/**
 * Send when the parent opted in and no alert went out in the last 24h (or ever). Exactly 24h
 * after the previous alert is allowed again; one millisecond earlier is not.
 */
export function shouldSendAlertEmail(
  lastAlertAt: Date | null,
  now: Date,
  emailAlerts: boolean,
): boolean {
  if (!emailAlerts) return false;
  if (lastAlertAt === null) return true;
  return now.getTime() - lastAlertAt.getTime() >= ALERT_EMAIL_INTERVAL_MS;
}

/** The alert message. Deliberately generic: no app names, no learner nickname. */
export function tamperAlertEmail(to: string): Email {
  return {
    to,
    subject: ALERT_EMAIL_SUBJECT,
    text: [
      'Assalamu alaykum,',
      '',
      'Quran Lock on your child’s phone says a permission it needs was turned off, so it may not',
      'lock the phone right now.',
      '',
      'To fix it, open Jariya, go to Family, choose your child, then Quran Lock.',
      '',
      'You get this email because you turned on email alerts. You can turn them off on the same',
      'screen.',
    ].join('\n'),
  };
}
