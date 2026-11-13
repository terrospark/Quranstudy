/** The quiz route for a chosen length, carrying the mode and range the length sheet was opened with. */
export function quizPath(params: { mode?: string; chapter?: string; from?: string; to?: string }, count: number): string {
  const qs = new URLSearchParams();
  qs.set('mode', params.mode ?? 'meaning');
  qs.set('count', String(count));
  if (params.chapter) qs.set('chapter', params.chapter);
  if (params.from) qs.set('from', params.from);
  if (params.to) qs.set('to', params.to);
  return `/practice/quiz?${qs.toString()}`;
}

export const LENGTHS = [10, 20] as const;
