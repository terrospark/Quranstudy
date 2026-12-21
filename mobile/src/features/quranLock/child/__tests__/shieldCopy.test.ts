import { copy } from '../../../../copy';
import { childShieldCopy } from '../shieldCopy';

describe('childShieldCopy', () => {
  it('asks for the portion only by default', () => {
    const c = childShieldCopy();
    expect(c.subtitleLocked).toBe(copy.quranChildShieldSubtitleLocked);
    expect(c.notifyBody).toBe(copy.quranChildNotifyBody);
  });

  it('names the adhkar when the Parent’s lock waits for them', () => {
    const c = childShieldCopy(true);
    expect(c.subtitleLocked).toBe(copy.quranChildShieldSubtitleLockedAdhkar);
    expect(c.subtitleNoNotifications).toBe(copy.quranChildShieldSubtitleNoNotificationsAdhkar);
    expect(c.notifyBody).toBe(copy.quranChildNotifyBodyAdhkar);
    expect(c.subtitleLocked).toContain('adhkar');
    expect(c.title).toBe(copy.quranChildShieldTitle);
  });
});
