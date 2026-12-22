import type { Chapter } from '../../api/types';
import { t } from '../../i18n/store';

const split = (key: string): [number, number] => {
  const [c, v] = key.split(':');
  return [Number(c), Number(v)];
};

/**
 * A daily portion as a title: "Al-Fatihah 1–7" within one surah, "Al-Fatihah 1 – Al-Baqarah 2:3"
 * across two, and "Surah 1 · 1–7" while the surah names are still loading.
 */
export function portionTitle(from: string, to: string, chapters: Chapter[]): string {
  const [c1, v1] = split(from);
  const [c2, v2] = split(to);
  const name = (id: number) => chapters.find((c) => c.id === id)?.nameSimple;
  // "Al-Fatihah " when the name is known, "Surah 1 · " until it is.
  const lead = (id: number) => {
    const n = name(id);
    return n ? `${n} ` : t('todayScreen.surahLead', { n: id });
  };

  if (c1 === c2) return v1 === v2 ? `${lead(c1)}${v1}` : `${lead(c1)}${v1}–${v2}`;
  return `${lead(c1)}${v1} – ${lead(c2)}${c2}:${v2}`;
}
