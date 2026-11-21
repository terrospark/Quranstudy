import type { WirdDay } from '../../api/family';

export const TOTAL_QUARTERS = 4;

export interface QuartersProgress {
  done: number;
  total: number;
  markers: boolean[];
  label: string;
}

export function calculateQuarters(historyDays?: WirdDay[], todayCompleted?: boolean): QuartersProgress {
  const completedDays = (historyDays ?? []).filter((d) => d.status === 'done').length;
  const effectiveDone = Math.max(completedDays, todayCompleted ? 1 : 0);
  const done = Math.min(TOTAL_QUARTERS, effectiveDone);
  const markers = Array.from({ length: TOTAL_QUARTERS }, (_, i) => i < done);
  const label = `This week: ${done} of ${TOTAL_QUARTERS} quarters`;
  return { done, total: TOTAL_QUARTERS, markers, label };
}
