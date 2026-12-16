import type { Reciter } from '../../api/types';

/**
 * Who each catalog entry is, so one person's recordings from different sources share a row, and how
 * their name is written in Arabic (the picker shows it in place of a photo). Arabic names follow
 * mp3quran.net's Arabic catalog; reciters whose Arabic spelling is not published are left out.
 * Keys: `qf-ayah:<id>`, `qf-chapter:<id>`, `mp3quran:<id>`, `alquranCloud:<id>`.
 */
const PEOPLE: readonly { arabic: string; keys: readonly string[] }[] = [
  { arabic: 'عبد الباسط عبد الصمد', keys: ['qf-ayah:2', 'qf-ayah:1', 'mp3quran:51'] },
  { arabic: 'عبد الرحمن السديس', keys: ['qf-ayah:3', 'mp3quran:54'] },
  { arabic: 'أبو بكر الشاطري', keys: ['qf-ayah:4'] },
  { arabic: 'هاني الرفاعي', keys: ['qf-ayah:5'] },
  { arabic: 'محمود خليل الحصري', keys: ['qf-ayah:12', 'qf-ayah:6'] },
  { arabic: 'مشاري راشد العفاسي', keys: ['qf-ayah:7'] },
  { arabic: 'محمد صديق المنشاوي', keys: ['qf-ayah:9', 'qf-ayah:8'] },
  { arabic: 'سعود الشريم', keys: ['qf-ayah:10'] },
  { arabic: 'محمد الطبلاوي', keys: ['qf-ayah:11'] },
  { arabic: 'بندر بليلة', keys: ['qf-chapter:160'] },
  { arabic: 'ماهر المعيقلي', keys: ['qf-chapter:159'] },
  { arabic: 'سعد الغامدي', keys: ['qf-chapter:13'] },
  { arabic: 'نورين محمد صديق', keys: ['qf-chapter:155'] },
  { arabic: 'محمد جبريل', keys: ['alquranCloud:ar.muhammadjibreel'] },
  { arabic: 'فارس عباد', keys: ['mp3quran:81'] },
  { arabic: 'ناصر القطامي', keys: ['mp3quran:86'] },
  { arabic: 'إدريس أبكر', keys: ['mp3quran:12'] },
  { arabic: 'خالد الجليل', keys: ['mp3quran:20'] },
  { arabic: 'عبد الله الجهني', keys: ['mp3quran:62'] },
  { arabic: 'صلاح بو خاطر', keys: ['mp3quran:46'] },
  { arabic: 'مصطفى إسماعيل', keys: ['mp3quran:288'] },
  { arabic: 'عبد الله المطرود', keys: ['mp3quran:59'] },
  { arabic: 'عبد المحسن القاسم', keys: ['mp3quran:67'] },
  { arabic: 'صلاح البدير', keys: ['mp3quran:43'] },
  { arabic: 'محمود علي البنا', keys: ['mp3quran:122'] },
  { arabic: 'عبد الله بصفر', keys: ['mp3quran:60'] },
  { arabic: 'علي الحذيفي', keys: ['mp3quran:74'] },
  { arabic: 'محمد أيوب', keys: ['mp3quran:109'] },
  { arabic: 'علي جابر', keys: ['mp3quran:76'] },
  { arabic: 'ياسر الدوسري', keys: ['mp3quran:92'] },
  { arabic: 'خليفة الطنيجي', keys: ['mp3quran:24'] },
  { arabic: 'أحمد العجمي', keys: ['mp3quran:5'] },
  { arabic: 'منصور السالمي', keys: ['mp3quran:245'] },
];

const BY_KEY = new Map(PEOPLE.flatMap((p, i) => p.keys.map((k) => [k, i] as const)));

export const catalogKey = (r: Pick<Reciter, 'id' | 'kind' | 'source'>) =>
  r.source === 'qf' ? `qf-${r.kind}:${r.id}` : `${r.source}:${r.id}`;

/** The same value for every recording by one person; the entry's own key for anyone not listed. */
export function personKey(r: Pick<Reciter, 'id' | 'kind' | 'source'>): string {
  const key = catalogKey(r);
  const person = BY_KEY.get(key);
  return person === undefined ? key : `person:${person}`;
}

export function arabicName(r: Pick<Reciter, 'id' | 'kind' | 'source'>): string | null {
  const person = BY_KEY.get(catalogKey(r));
  return person === undefined ? null : PEOPLE[person].arabic;
}
