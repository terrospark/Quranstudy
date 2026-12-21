import fs from 'fs';
import path from 'path';

/**
 * A guest who pushes an account-only route is sent to the app's first screen by expo-router, with
 * no message. So every push to one, from code a guest can reach, must sit in a file that asks
 * whether this is a guest, or be listed below with the reason a guest never gets there.
 */
const ROOT = path.join(__dirname, '..', '..');

/** Files with no guest check of their own, and who keeps guests out of them. */
const SIGNED_IN_ONLY: Record<string, string> = {
  'src/screens/journey/JourneySwift.tsx': 'app/(tabs)/journey.tsx shows GuestProgress to a guest',
  'src/screens/journey/JourneyNative.tsx': 'app/(tabs)/journey.tsx shows GuestProgress to a guest',
  'src/features/progress/LearnerCardSwift.tsx': 'drawn by JourneySwift only',
  'src/features/today/PortionHero.tsx': 'Today draws GuestPortionHero for a guest; this one needs a learner',
  'src/screens/today/PortionHeroSwift.tsx': 'Today draws GuestPortionHeroSwift for a guest; this one needs a learner',
  'src/features/today/ReviewCard.tsx': 'only shown with reviews due, which a guest has none of',
  'src/screens/today/TodayCardsSwift.tsx': 'review card only shown with reviews due, which a guest has none of',
  'src/features/grammar/route.ts': 'the Arabic Ladder is drawn by LearnNative, and app/(tabs)/learn.tsx shows FatihahGuest to a guest',
  'src/features/onboarding/DayStep.tsx': 'the Change link is drawn only when the welcome passes signedIn (app/welcome.tsx passes signedIn={!!learnerId})',
  'src/features/family/CreateProfileForm.tsx': 'pushes only after the profile was created, which needs a session',
  'src/features/today/heroGo.ts': 'run only by PortionHero and PortionHeroSwift, which need a learner',
  'app/quran-self-lock.tsx': 'Settings shows its row only to a signed-in Learner (showSelfLockRow)',
};

const GUEST_CHECK = /\buse(IsGuest|SignedIn|Auth)\b/;
const TARGET = /(?:push|replace|navigate)\(\s*[`'"]([^`'"$]*)|pathname:\s*[`'"]([^`'"]+)|href=\{?[`'"]([^`'"$]*)/g;

function sources(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      if (entry.name !== '__tests__' && entry.name !== 'generated') sources(rel, out);
    } else if (/\.tsx?$/.test(entry.name) && !/\.test\./.test(entry.name)) out.push(rel);
  }
  return out;
}

const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

/** Screens inside a `<Stack.Protected>` whose guard needs a session. */
function protectedRoutes(): Set<string> {
  const names = new Set<string>();
  for (const block of read('app/_layout.tsx').matchAll(/<Stack\.Protected guard=\{([^}]*)\}>([\s\S]*?)<\/Stack\.Protected>/g)) {
    if (!/session/.test(block[1])) continue;
    for (const screen of block[2].matchAll(/name="([^"]+)"/g)) names.add(screen[1]);
  }
  return names;
}

function isProtected(target: string, names: Set<string>): boolean {
  const route = target.replace(/^\//, '').split('?')[0].replace(/\/$/, '');
  for (const name of names) {
    if (route === name || route.startsWith(`${name}/`)) return true;
    if (name.endsWith('/index') && route === name.slice(0, -'/index'.length)) return true;
  }
  return false;
}

function resolve(from: string, spec: string): string | null {
  if (!spec.startsWith('.')) return null;
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
  for (const candidate of [`${base}.tsx`, `${base}.ts`, `${base}.ios.tsx`, `${base}/index.tsx`, `${base}/index.ts`]) {
    if (fs.existsSync(path.join(ROOT, candidate))) return candidate;
  }
  return null;
}

/** Everything imported, directly or not, by a screen a guest can open. */
function guestReachable(names: Set<string>): Set<string> {
  const open = sources('app').filter((file) => {
    const route = file.replace(/^app\//, '').replace(/\.tsx?$/, '');
    return !file.includes('_layout') && !isProtected(route, names);
  });
  const seen = new Set<string>();
  const queue = [...open];
  while (queue.length) {
    const file = queue.shift()!;
    if (seen.has(file)) continue;
    seen.add(file);
    for (const hit of read(file).matchAll(/(?:from|require\()\s*['"]([^'"]+)['"]/g)) {
      const next = resolve(file, hit[1]);
      if (next && !seen.has(next)) queue.push(next);
    }
  }
  return seen;
}

function pushes(file: string, names: Set<string>): string[] {
  const hits: string[] = [];
  read(file)
    .split('\n')
    .forEach((line, i) => {
      for (const match of line.matchAll(TARGET)) {
        const target = match[1] || match[2] || match[3];
        if (target?.startsWith('/') && isProtected(target, names)) hits.push(`${file}:${i + 1} -> ${target}`);
      }
    });
  return hits;
}

const names = protectedRoutes();
const reachable = guestReachable(names);

it('reads the account-only routes from the root layout', () => {
  expect(names.has('words/study')).toBe(true);
  expect(names.has('review')).toBe(true);
  expect(names.has('family/index')).toBe(true);
  expect(names.has('sign-in')).toBe(false);
  expect(names.has('reader/[chapter]')).toBe(false);
  expect(names.has('settings')).toBe(false);
});

it('sees the word sheet as guest-reachable, and its push to the study list', () => {
  expect(reachable.has('src/features/roots/WordGrammarSection.tsx')).toBe(true);
  expect(pushes('src/features/roots/WordGrammarSection.tsx', names).join()).toContain('/words/study');
});

it('no guest-reachable file pushes an account-only route without asking whether this is a guest', () => {
  const unguarded = [...reachable]
    .filter((file) => !GUEST_CHECK.test(read(file)) && !(file in SIGNED_IN_ONLY))
    .flatMap((file) => pushes(file, names));
  expect(unguarded).toEqual([]);
});

it('the signed-in-only list holds no stale entries', () => {
  const stale = Object.keys(SIGNED_IN_ONLY).filter(
    (file) => !reachable.has(file) || GUEST_CHECK.test(read(file)) || pushes(file, names).length === 0,
  );
  expect(stale).toEqual([]);
});
