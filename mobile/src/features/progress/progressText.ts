import { GOAL_LABELS, LEVEL_LABELS, type Goal, type Level } from '../../api/family';
import { copy } from '../../copy';
import type { MessageKey } from '../../i18n/generated/catalog';
import { t } from '../../i18n/store';

/** Wording for the Progress tab (progress.* in shared/strings), shared by both renderers; read at render time. */
export const progressText = (key: ProgressKey, params?: Record<string, string | number>) => t(`progress.${key}`, params);

type ProgressKey = Extract<MessageKey, `progress.${string}`> extends `progress.${infer K}` ? K : never;

const STAGES = ['unseen', 'introduced', 'learning', 'developing', 'established', 'mastered'] as const;
const DIMENSIONS = ['recognition', 'meaning', 'context', 'retention'] as const;

export const vocabularyStages = STAGES;
export const vocabularyDimensions = DIMENSIONS;
export const stageLabel = (stage: (typeof STAGES)[number]) => t(`progress.stage.${stage}`);
export const dimensionLabel = (dim: (typeof DIMENSIONS)[number]) => t(`progress.dimension.${dim}`);

/** A server code nobody has given words to yet: "some_code" as "Some Code". */
const plainCode = (code: string) => code.split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

/** What a Hifz target covers; a dash when it has no scope. */
export function scopeLabel(scope: string | null): string {
  if (!scope) return '—';
  return scope === 'juz' || scope === 'surahs' ? t(`progress.scope.${scope}`) : plainCode(scope);
}

const BADGES = ['first_lesson', 'first_khatmah', 'unit_letters', 'unit_sounds', 'unit_joining'] as const;

/** A badge's name from its server key, streak_7 included. */
export function badgeLabel(key: string): string {
  const known = BADGES.find((b) => b === key);
  if (known) return t(`progress.badge.${known}`);
  const days = /^streak_(\d+)$/.exec(key)?.[1];
  return days ? copy.streakDays(Number(days)) : plainCode(key);
}

/** "Reading fluently · Memorize", with a dash for whichever is not set. */
export const levelAndGoal = (level: string | null, goal: string | null) =>
  `${LEVEL_LABELS[level as Level] ?? '—'} · ${GOAL_LABELS[goal as Goal] ?? '—'}`;

/** A whole number with Western digits and grouping, whatever the phone's region. */
export const wholeNumber = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ',');
