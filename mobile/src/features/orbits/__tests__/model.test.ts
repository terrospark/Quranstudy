import {
  bodyAt,
  bodyPoint,
  buildOrbits,
  daysSince,
  freshness,
  greetingKind,
  nextStep,
  ringOf,
  sessionSteps,
  type OrbitsModel,
} from '../model';

const now = new Date('2026-12-05T10:00:00Z');
const ago = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();
const info = [
  { id: 1, versesCount: 7 },
  { id: 2, versesCount: 286 },
  { id: 67, versesCount: 30 },
  { id: 112, versesCount: 4 },
];

describe('freshness and rings', () => {
  it('counts whole days since a review, and null when never reviewed', () => {
    expect(daysSince(ago(3), now)).toBe(3);
    expect(daysSince(null, now)).toBeNull();
  });

  it('fades from fresh to a floor, never to nothing', () => {
    expect(freshness(0)).toBe(1);
    expect(freshness(30)).toBeLessThan(1);
    expect(freshness(30)).toBeGreaterThan(freshness(60));
    expect(freshness(365)).toBe(freshness(60));
    expect(freshness(365)).toBeGreaterThan(0.3);
    expect(freshness(null)).toBe(freshness(60));
  });

  it('puts the lesson in progress closest, then recent, then older revision', () => {
    expect(ringOf({ key: 1, learning: 2, memorized: 3, lastReviewedAt: null }, 1)).toBe(0);
    expect(ringOf({ key: 1, learning: 0, memorized: 7, lastReviewedAt: null }, 2)).toBe(1);
    expect(ringOf({ key: 1, learning: 0, memorized: 7, lastReviewedAt: null }, 20)).toBe(2);
    expect(ringOf({ key: 1, learning: 0, memorized: 7, lastReviewedAt: null }, 90)).toBe(3);
    expect(ringOf({ key: 1, learning: 0, memorized: 7, lastReviewedAt: null }, null)).toBe(3);
  });
});

describe('buildOrbits', () => {
  const chapters = {
    1: { key: 1, learning: 0, memorized: 7, lastReviewedAt: ago(1) },
    2: { key: 2, learning: 0, memorized: 0, lastReviewedAt: null },
    67: { key: 67, learning: 10, memorized: 12, lastReviewedAt: ago(0) },
    112: { key: 112, learning: 0, memorized: 4, lastReviewedAt: ago(80) },
  };

  it('shows only surahs with something held, on the ring their revision puts them', () => {
    const m = buildOrbits(chapters, new Set([112]), info, now);
    expect(m.count).toBe(3);
    const where = Object.fromEntries(m.rings.flatMap((r, i) => r.map((b) => [b.chapter, i])));
    expect(where).toEqual({ 1: 1, 67: 0, 112: 3 });
  });

  it('marks due surahs, part-held surahs and fading ones', () => {
    const m = buildOrbits(chapters, new Set([112]), info, now);
    const all = m.rings.flat();
    const by = (c: number) => all.find((b) => b.chapter === c)!;
    expect(by(112).due).toBe(true);
    expect(by(1).due).toBe(false);
    expect(by(67).share).toBeCloseTo(12 / 30);
    expect(by(1).share).toBe(1);
    expect(by(1).gold).toBe(true);
    expect(by(112).gold).toBe(false);
    expect(by(112).fresh).toBeLessThan(by(1).fresh);
  });

  it('is empty with no data, and remembers the most recent review', () => {
    expect(buildOrbits(undefined, new Set(), undefined, now).count).toBe(0);
    expect(buildOrbits(chapters, new Set(), info, now).lastReviewDays).toBe(0);
  });

  it('gives the same layout for the same data', () => {
    const a = buildOrbits(chapters, new Set(), info, now);
    const b = buildOrbits(chapters, new Set(), info, now);
    expect(a.rings.flat().map((x) => x.angle)).toEqual(b.rings.flat().map((x) => x.angle));
  });
});

describe('greeting', () => {
  const model = (over: Partial<OrbitsModel>): OrbitsModel => ({ rings: [[], [], [], []], count: 3, lastReviewDays: 0, ...over });
  const thursday = new Date(2026, 11, 3, 10);
  const friday = new Date(2026, 11, 4, 10);

  it('welcomes a new learner, and says when today is done', () => {
    expect(greetingKind(model({ count: 0 }), thursday, 10, false)).toBe('empty');
    expect(greetingKind(model({}), thursday, 10, true)).toBe('done');
  });

  it('welcomes back without blame after three days away', () => {
    expect(greetingKind(model({ lastReviewDays: 3 }), friday, 1, false)).toBe('back');
  });

  it('offers a fresh start on Jumu’ah and at a new Hijri month', () => {
    expect(greetingKind(model({}), friday, 10, false)).toBe('friday');
    expect(greetingKind(model({}), thursday, 2, false)).toBe('month');
    expect(greetingKind(model({}), thursday, 10, false)).toBe('salaam');
  });
});

describe('session steps', () => {
  it('revises first, then the new lesson', () => {
    const s = sessionSteps(5, '/memorize/method', false, '/review');
    expect(s.map((x) => [x.kind, x.state])).toEqual([
      ['revise', 'current'],
      ['new', 'later'],
    ]);
    expect(nextStep(s)?.route).toBe('/review');
  });

  it('goes to the new lesson when nothing is due, and ends when it is done', () => {
    expect(nextStep(sessionSteps(0, '/memorize/method', false, '/review'))?.route).toBe('/memorize/method');
    expect(nextStep(sessionSteps(0, null, true, '/review'))).toBeNull();
  });
});

describe('finding a tapped light', () => {
  it('finds the light under a finger after its ring has turned', () => {
    const m = buildOrbits({ 1: { key: 1, learning: 0, memorized: 7, lastReviewedAt: ago(1) } }, new Set(), info, now);
    const body = m.rings[1][0];
    const radii = [50, 80, 110, 140];
    const turns = [0, 1.2, 0, 0];
    const p = bodyPoint(body, radii[1], turns[1]);
    expect(bodyAt(m, radii, turns, p.x + 3, p.y - 3)?.chapter).toBe(1);
    expect(bodyAt(m, radii, turns, -p.x, -p.y)).toBeNull();
  });
});
