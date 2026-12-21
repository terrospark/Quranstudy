import type {
  DailyPortionInput,
} from '../../api/family';
import type { DailyPortionSettings, DailyPortionUnit, MemorizeUnit, PortionWays } from '../../api/types';
import { copy } from '../../copy';
import { MEMORIZE_MAX, MEMORIZE_START, READ_MAX, READ_START, pace, summaryParts } from './ways';

/** What the "Your Daily Portion" page edits before Save. Both sides are always held, so switching a way on again keeps its numbers. */
export interface PortionDraft {
  ways: PortionWays;
  unit: DailyPortionUnit;
  amount: number;
  memorizeUnit: MemorizeUnit;
  memorizeAmount: number;
  /** Morning and evening adhkar count toward the day. */
  includeAdhkar: boolean;
  /** Set only by a "Start from" choice: a verse key. */
  readStart?: string;
  memorizeStart?: string;
}

/** Minutes are a reading count only; with memorizing in the day the read unit counts ayat, pages or juz. */
const STEP = { ayahs: 1, pages: 1, juz: 1, minutes: 5 } as const;

const clampRead = (unit: DailyPortionUnit, n: number) => Math.min(READ_MAX[unit], Math.max(1, Math.round(n)));
const clampMemorize = (unit: MemorizeUnit, n: number) => Math.min(MEMORIZE_MAX[unit], Math.max(1, Math.round(n)));

export function draftFromSettings(s: DailyPortionSettings | null): PortionDraft {
  if (!s) {
    return {
      ways: 'read',
      unit: 'ayahs',
      amount: READ_START.ayahs,
      memorizeUnit: 'ayahs',
      memorizeAmount: MEMORIZE_START.ayahs,
      includeAdhkar: false,
    };
  }
  const memorizeUnit = s.memorizeUnit ?? 'ayahs';
  return {
    ways: s.ways ?? 'read',
    unit: s.unit,
    amount: clampRead(s.unit, s.amount),
    memorizeUnit,
    memorizeAmount: s.memorizeAmount ? clampMemorize(memorizeUnit, s.memorizeAmount) : MEMORIZE_START[memorizeUnit],
    includeAdhkar: !!s.includeAdhkar,
  };
}

export const pickAdhkar = (d: PortionDraft, includeAdhkar: boolean): PortionDraft => ({ ...d, includeAdhkar });

export function pickWays(d: PortionDraft, ways: PortionWays): PortionDraft {
  if (ways !== 'read' && d.unit === 'minutes') return { ...d, ways, unit: 'ayahs', amount: READ_START.ayahs };
  return { ...d, ways };
}

export function pickReadUnit(d: PortionDraft, unit: DailyPortionUnit): PortionDraft {
  return unit === d.unit ? d : { ...d, unit, amount: READ_START[unit], readStart: unit === 'minutes' ? undefined : d.readStart };
}

export function pickMemorizeUnit(d: PortionDraft, unit: MemorizeUnit): PortionDraft {
  return unit === d.memorizeUnit ? d : { ...d, memorizeUnit: unit, memorizeAmount: MEMORIZE_START[unit] };
}

export const stepRead = (d: PortionDraft, dir: 1 | -1): PortionDraft => ({
  ...d,
  amount: clampRead(d.unit, d.amount + dir * STEP[d.unit]),
});

export const stepMemorize = (d: PortionDraft, dir: 1 | -1): PortionDraft => ({
  ...d,
  memorizeAmount: clampMemorize(d.memorizeUnit, d.memorizeAmount + dir),
});

export const readsIn = (ways: PortionWays) => ways !== 'memorize';
export const memorizesIn = (ways: PortionWays) => ways !== 'read';

/** The draft shaped as saved settings, so the same `summaryParts` that Today uses words the summary. */
function asSettings(d: PortionDraft, current: DailyPortionSettings | null = null): DailyPortionSettings {
  return {
    unit: d.unit,
    amount: d.amount,
    ways: d.ways,
    memorizeUnit: d.memorizeUnit,
    memorizeAmount: d.memorizeAmount,
    memorizeStartPosition: null,
    reminderTime: current?.reminderTime ?? null,
    timezone: current?.timezone ?? '',
    includeAdhkar: d.includeAdhkar,
  };
}

export const amountLabel = (unit: DailyPortionUnit, amount: number) => `${amount} ${copy.unitLabel(amount, unit)}`;

/** The same sentence for settings already saved (the parent's child page). */
export const settingsSummary = (s: DailyPortionSettings): string => draftSummary(draftFromSettings(s));

/** One sentence: "Each day: read 2 pages, or memorize 3 ayat. The first one you finish completes your day." */
export function draftSummary(d: PortionDraft): string {
  const { read, memorize } = summaryParts(asSettings(d));
  if (read && memorize) return copy.portionSummaryEither(amountLabel(read.unit, read.amount), amountLabel(memorize.unit, memorize.amount));
  if (memorize) return copy.portionSummaryMemorize(amountLabel(memorize.unit, memorize.amount));
  return read ? copy.portionSummaryRead(amountLabel(read.unit, read.amount)) : '';
}

/** "At this pace you read the whole Qur’an in about 7 months." Null for minutes, which have no fixed length. */
export function paceLine(way: 'read' | 'memorize', d: PortionDraft): string | null {
  const unit = way === 'read' ? d.unit : d.memorizeUnit;
  if (unit === 'minutes') return null;
  const { value, period } = pace(unit, way === 'read' ? d.amount : d.memorizeAmount);
  return copy.portionPace(way, value, period);
}

const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Lagos';

/** The request body: reminder and timezone are kept as saved; the memorize side is sent only while memorizing is part of the day. */
export function draftToInput(d: PortionDraft, current: DailyPortionSettings | null): DailyPortionInput {
  const memorizing = memorizesIn(d.ways);
  return {
    unit: d.unit,
    amount: clampRead(d.unit, d.amount),
    reminderTime: current?.reminderTime ?? null,
    timezone: current?.timezone ?? deviceZone(),
    // Only a change of way is sent, so a read-only Learner's body is what it always was.
    ...(d.ways !== (current?.ways ?? 'read') ? { ways: d.ways } : {}),
    // Likewise the adhkar choice: left out, the server keeps what is stored.
    ...(d.includeAdhkar !== !!current?.includeAdhkar ? { includeAdhkar: d.includeAdhkar } : {}),
    ...(d.readStart && d.unit !== 'minutes' ? { startPosition: d.readStart } : {}),
    ...(memorizing
      ? {
          memorizeUnit: d.memorizeUnit,
          memorizeAmount: clampMemorize(d.memorizeUnit, d.memorizeAmount),
          ...(d.memorizeStart ? { memorizeStartPosition: d.memorizeStart } : {}),
        }
      : {}),
  };
}
