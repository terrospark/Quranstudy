import { copy } from '../copy';

// The project has no Node typings, so describe the few calls used here.
type Entry = { name: string; isDirectory(): boolean };
const fs = jest.requireActual('fs') as {
  readdirSync(dir: string, o: { withFileTypes: true }): Entry[];
  readFileSync(file: string, enc: 'utf8'): string;
};
const path = jest.requireActual('path') as {
  join(...p: string[]): string;
  resolve(...p: string[]): string;
  relative(a: string, b: string): string;
};
declare const __dirname: string;

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === '__tests__' || e.name === 'node_modules' ? [] : files(p);
    return e.name.endsWith('.tsx') ? [p] : [];
  });
}

/** Rendered text only: JSX text, string-ish values of label-like props, and Text-style template strings. */
function rendered(src: string): string[] {
  const out: string[] = [];
  // JSX text sits between a tag's `>` and the next `<`; code between them (`=>`, `;`, calls) is not text.
  for (const m of src.matchAll(/(?<![=-])>([^<>{}]+)</g)) if (!/[;=()]/.test(m[1])) out.push(m[1]);
  for (const m of src.matchAll(/\b(?:accessibilityLabel|accessibilityHint|title|placeholder|label|hint|text|detail)=(?:"([^"]*)"|'([^']*)'|\{\s*(?:"([^"]*)"|'([^']*)'|`([^`]*)`)\s*\})/g)) {
    out.push(m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5]);
  }
  // JSX expressions that are plain string / template literals: {'...'} or {`...`}
  for (const m of src.matchAll(/\{\s*(?:"([^"\n]*)"|'([^'\n]*)'|`([^`\n]*)`)\s*\}/g)) out.push(m[1] ?? m[2] ?? m[3]);
  // Module-level user copy constants and error messages
  for (const m of src.matchAll(/(?:const\s+[A-Z_]+\s*=|\?|:|=>|\(|,)\s*(?:"([^"\n]*\s[^"\n]*)"|'([^'\n]*\s[^'\n]*)'|`([^`\n]*\s[^`\n]*)`)/g)) {
    out.push(m[1] ?? m[2] ?? m[3]);
  }
  return out;
}

describe('copy', () => {
  it('has the words for the child lock on iPhone', () => {
    expect(copy.quranChildIntro.length).toBeGreaterThan(0);
    expect(copy.quranLockParentLocking({ device: 'Yusuf’s iPhone' })).toContain('Yusuf’s iPhone');
    expect(copy.quranLockParentLockingIphone({ device: 'A', strength: copy.quranLockStrengthFirm })).toContain('Firm lock');
    expect(copy.quranChildStatusOn({ strength: 'Soft lock' })).toContain('Soft lock');
    expect(copy.quranChildDisclosure).toHaveLength(5);
    expect(copy.quranLockParentSetupOnPhoneSteps).toHaveLength(4);
    expect(copy.quranLockTamper.screen_time_revoked.length).toBeGreaterThan(0);
    expect(copy.quranLockParentUse({ label: 'Maps' })).toContain('Maps');
    expect(copy.quranLockParentUnlockedUntil({ time: '4:30' })).toContain('4:30');
  });

  it('formats streak and goal copy', () => {
    expect(copy.streakDays(1)).toBe('1 day flowing');
    expect(copy.streakDays(12)).toBe('12 days flowing');
    expect(copy.streamToGo(6)).toBe('6 ayat until your stream joins');
    expect(copy.streamToGo(1)).toBe('1 ayah until your stream joins');
    expect(copy.longest(9)).toBe('Longest: 9');
    expect(copy.dailyGoal).toBe('Daily Portion');
    expect(copy.restDay).toBe('A rest day keeps your streak');
    expect(copy.noGoal).toBe('No Daily Portion yet');
    expect(copy.setGoal).toBe('Set a Daily Portion');
    expect(copy.streamJoined).toBe('Your stream joined the family flow');
  });

  it('names juz instead of falling into minutes', () => {
    expect(copy.unitLabel(3, 'juz')).toBe('juz');
    expect(copy.portionReadToday(2, 'juz')).toBe('2 juz read today');
    expect(copy.todayGoal(1, 3, 'juz')).toBe("Today's portion: 1 of 3 juz");
    expect(copy.streamToGo(2, 'juz')).toBe('2 juz until your stream joins');
    expect(copy.flowedIntoRiver(1, 'juz')).toBe('1 juz added to the family flow');
  });

  it('words a pace and the portion summary', () => {
    expect(copy.portionPace('read', 7, 'months')).toBe('At this pace you read the whole Qur’an in about 7 months.');
    expect(copy.portionPace('memorize', 1, 'years')).toBe('At this pace you memorize the whole Qur’an in about 1 year.');
    expect(copy.portionSummaryEither('2 pages', '3 ayat')).toBe(
      'Each day: read 2 pages, or memorize 3 ayat. The first one you finish completes your day.',
    );
  });

  // CONTEXT.md: Learners see "Daily Portion" in every client; "daily goal" is the avoided word.
  // The legal text (features/account/content) is a synced copy of the published policy and is checked below.
  it('no user-facing file says daily goal', () => {
    const root = path.resolve(__dirname, '../..');
    const bad: string[] = [];
    for (const dir of ['app', 'src']) {
      for (const f of files(path.join(root, dir))) {
        for (const s of rendered(fs.readFileSync(f, 'utf8'))) {
          if (f.includes(path.join('features', 'account', 'content'))) continue;
          if (/\bdaily( reading)? goal\b/i.test(s)) bad.push(`${path.relative(root, f)}: ${s.trim().slice(0, 80)}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });
});

describe('legal text', () => {
  it('the privacy policy and credits never say "daily portion"', () => {
    const { PRIVACY_MD, CREDITS_MD } = jest.requireActual('../features/account/content') as Record<string, string>;
    expect(PRIVACY_MD).toMatch(/daily goal/);
    expect(`${PRIVACY_MD}\n${CREDITS_MD ?? ''}`).not.toMatch(/daily[ -]portion/i);
  });
});

describe('credits', () => {
  it('credit the Quranic Arabic Corpus for root and grammar data', () => {
    const { CREDITS_MD } = jest.requireActual('../features/account/content') as Record<string, string>;
    expect(CREDITS_MD).toMatch(/Quranic Arabic Corpus/);
    expect(CREDITS_MD).toMatch(/corpus\.quran\.com/);
  });
});
