/** 950 → "950", 894700 → "894.7k", 12000 → "12k", 1250000 → "1.3m". */
export function formatCompact(n: number): string {
  const short = (v: number, unit: string) => {
    const s = (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, '');
    return `${s}${unit}`;
  };
  if (n < 1000) return String(Math.round(n));
  if (n < 1_000_000) return short(n / 1000, 'k');
  return short(n / 1_000_000, 'm');
}

/** Seconds as "16h 30m", "45m", or "0m" under a minute. */
export function formatDuration(seconds: number): string {
  const minutes = Math.floor(Math.max(0, seconds) / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/** A rounded whole percent; "0%" when there is no total. */
export function formatPercent(part: number, total: number): string {
  if (total <= 0) return '0%';
  return `${Math.round((part / total) * 100)}%`;
}
