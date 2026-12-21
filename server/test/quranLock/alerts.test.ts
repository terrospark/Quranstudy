import { describe, expect, it } from 'vitest';
import {
  ALERT_EMAIL_INTERVAL_MS,
  ALERT_EMAIL_SUBJECT,
  shouldSendAlertEmail,
  tamperAlertEmail,
} from '../../src/quranLock/alerts.js';

const NOW = new Date('2026-11-25T10:00:00Z');
const ago = (ms: number) => new Date(NOW.getTime() - ms);

describe('shouldSendAlertEmail', () => {
  it('sends when never alerted and alerts are on', () => {
    expect(shouldSendAlertEmail(null, NOW, true)).toBe(true);
  });
  it('never sends when alerts are off', () => {
    expect(shouldSendAlertEmail(null, NOW, false)).toBe(false);
    expect(shouldSendAlertEmail(ago(ALERT_EMAIL_INTERVAL_MS * 5), NOW, false)).toBe(false);
  });
  it('does not send 1 ms before the 24h mark', () => {
    expect(shouldSendAlertEmail(ago(ALERT_EMAIL_INTERVAL_MS - 1), NOW, true)).toBe(false);
  });
  it('sends at exactly 24h and after', () => {
    expect(shouldSendAlertEmail(ago(ALERT_EMAIL_INTERVAL_MS), NOW, true)).toBe(true);
    expect(shouldSendAlertEmail(ago(ALERT_EMAIL_INTERVAL_MS + 1), NOW, true)).toBe(true);
  });
  it('does not send right after a previous alert', () => {
    expect(shouldSendAlertEmail(NOW, NOW, true)).toBe(false);
  });
});

describe('tamperAlertEmail', () => {
  const mail = tamperAlertEmail('parent@example.org');
  it('uses the exact subject and recipient', () => {
    expect(mail.subject).toBe('Quran Lock may be off on your child’s phone');
    expect(ALERT_EMAIL_SUBJECT).toBe('Quran Lock may be off on your child’s phone');
    expect(mail.to).toBe('parent@example.org');
  });
  it('names no apps, no tamper type and no learner', () => {
    const text = mail.text.toLowerCase();
    for (const word of [
      'whatsapp',
      'youtube',
      'tiktok',
      'usage_access',
      'overlay_revoked',
      'nickname',
    ])
      expect(text).not.toContain(word);
  });
});
