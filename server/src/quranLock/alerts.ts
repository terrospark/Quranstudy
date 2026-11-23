// Pure helpers for the Quran Lock tamper alert email. No DB, no clock reads.

import type { Email } from '../email/mailer.js';

/** At most one tamper email per learner in this window. */
export const ALERT_EMAIL_INTERVAL_MS = 86_400_000;

export const ALERT_EMAIL_SUBJECT = 'Quran Lock needs attention';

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
      'Assalamu alaikum,',
      '',
      'Quran Lock on your child’s phone reported that something it needs was switched off, so it',
      'may not be able to lock the phone right now.',
      '',
      'Open Jariya, go to Family and choose Quran Lock to see what happened and get it working',
      'again. You are receiving this because you turned on email alerts; you can turn them off in',
      'the same place.',
    ].join('\n'),
  };
}
