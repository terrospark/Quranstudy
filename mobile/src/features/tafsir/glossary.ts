/**
 * Plain-language, non-sectarian summaries for common terms in English tafsir.
 * A qualified human reviewer must review every definition before release.
 */
export interface GlossaryEntry {
  term: string;
  spellings: readonly string[];
  definition: string;
}

export const TAFSIR_GLOSSARY: readonly GlossaryEntry[] = [
  { term: 'taqwa', spellings: ['taqwa', 'taqwā'], definition: 'Awareness of God that guides a person toward what is right and away from what is wrong.' },
  { term: 'ghayb', spellings: ['ghayb'], definition: 'What is beyond ordinary human perception or direct observation.' },
  { term: 'salah', spellings: ['salah', 'salat', 'ṣalāh', 'ṣalāt'], definition: 'The prescribed acts of worship performed at set times each day.' },
  { term: 'zakah', spellings: ['zakah', 'zakat', 'zakāh'], definition: 'A form of obligatory giving intended to support eligible people and purposes.' },
  { term: 'sabr', spellings: ['sabr', 'ṣabr'], definition: 'Steadfast patience and perseverance through difficulty and in doing what is right.' },
  { term: 'shirk', spellings: ['shirk'], definition: 'Associating anything with God in the worship or devotion that is due to God alone.' },
  { term: 'tawhid', spellings: ['tawhid', 'tawḥīd'], definition: 'The belief that God is one and unique, without partner.' },
  { term: 'iman', spellings: ['iman', 'īmān'], definition: 'Faith or trust in God and the teachings accepted as central to Islam.' },
  { term: 'kufr', spellings: ['kufr'], definition: 'In Islamic usage, rejection or denial of faith; its precise meaning depends on context.' },
  { term: 'nifaq', spellings: ['nifaq', 'nifāq'], definition: 'A mismatch between a person’s outward profession of faith and inner belief or intention.' },
  { term: 'dhikr', spellings: ['dhikr', 'zikr'], definition: 'Remembering and mentioning God, in the heart or through words and acts.' },
  { term: 'du’a', spellings: ['dua', "du'a", 'duʿāʾ', 'du’ā'], definition: 'A personal supplication or appeal to God.' },
  { term: 'hajj', spellings: ['hajj', 'ḥajj'], definition: 'The pilgrimage to Makkah required of Muslims who are able to undertake it.' },
  { term: 'umrah', spellings: ['umrah', 'ʿumrah'], definition: 'A pilgrimage to Makkah that may be performed outside the specific days of Hajj.' },
  { term: 'sawm', spellings: ['sawm', 'ṣawm'], definition: 'Fasting, which includes abstaining from food and drink during the day, as prescribed in Ramadan.' },
  { term: 'ramadan', spellings: ['ramadan', 'ramaḍān', 'ramadhan'], definition: 'The ninth month of the Islamic lunar calendar, during which Muslims traditionally fast.' },
  { term: 'jihad', spellings: ['jihad', 'jihād'], definition: 'Striving or exerting effort; the term’s meaning depends on its context.' },
  { term: 'fitnah', spellings: ['fitnah', 'fitna'], definition: 'A trial, test, or source of discord; the intended sense depends on context.' },
  { term: 'hidayah', spellings: ['hidayah', 'hidāyah'], definition: 'Guidance, especially guidance toward faith and right conduct.' },
  { term: 'rahmah', spellings: ['rahmah', 'raḥmah', 'rahma'], definition: 'Mercy, compassion, or care.' },
  { term: 'akhirah', spellings: ['akhirah', 'ākhirah', 'aakhirah'], definition: 'The life or existence understood in Islam to follow death.' },
  { term: 'dunya', spellings: ['dunya', 'dunyā'], definition: 'The present worldly life, often contrasted with the afterlife.' },
  { term: 'jannah', spellings: ['jannah'], definition: 'The garden or paradise described in Islamic teachings as a reward in the afterlife.' },
  { term: 'jahannam', spellings: ['jahannam'], definition: 'The name used in Islamic teachings for the place or state of punishment in the afterlife.' },
  { term: 'tawbah', spellings: ['tawbah', 'tawba'], definition: 'Turning back to God in repentance and seeking forgiveness after wrongdoing.' },
  { term: 'ihsan', spellings: ['ihsan', 'iḥsān'], definition: 'Excellence in worship and conduct, with awareness that God knows one’s actions.' },
  { term: 'sunnah', spellings: ['sunnah', 'sunna'], definition: 'The example and practice of the Prophet Muhammad, known through transmitted reports.' },
  { term: 'hadith', spellings: ['hadith', 'ḥadīth', 'hadeeth'], definition: 'A transmitted report of the words, actions, or approvals of the Prophet Muhammad; in Shia usage, also of the Imams.' },
  { term: 'fiqh', spellings: ['fiqh'], definition: 'The study of Islamic law and practice, as understood and worked out by scholars.' },
  { term: 'ummah', spellings: ['ummah', 'umma'], definition: 'A community, especially the worldwide community of Muslims.' },
  { term: 'qiblah', spellings: ['qiblah', 'qibla', 'kibla'], definition: 'The direction Muslims face during prescribed prayer, toward the Kaaba in Makkah.' },
  { term: 'wudu', spellings: ['wudu', 'wuḍū', 'wudhu'], definition: 'A prescribed washing performed before prayer and some other acts of worship.' },
  { term: 'halal', spellings: ['halal', 'ḥalāl'], definition: 'Permitted or lawful according to Islamic teachings.' },
  { term: 'haram', spellings: ['haram', 'ḥarām'], definition: 'Prohibited according to Islamic teachings; specific rulings depend on evidence and context.' },
  { term: 'riba', spellings: ['riba', 'ribā'], definition: 'A term in Islamic teachings for prohibited increase in certain financial dealings; its application is discussed in jurisprudence.' },
  { term: 'sadaqah', spellings: ['sadaqah', 'sadaqa', 'ṣadaqah'], definition: 'Voluntary giving or an act of charity.' },
  { term: 'ayah', spellings: ['ayah', 'āyah', 'ayat'], definition: 'A verse of the Qur’an; the word can also mean a sign or indication.' },
  { term: 'surah', spellings: ['surah', 'sūrah', 'sura'], definition: 'One of the named chapters of the Qur’an.' },
  { term: 'mushaf', spellings: ['mushaf', 'muṣḥaf'], definition: 'A written copy or codex of the Qur’an.' },
  { term: 'tafsir', spellings: ['tafsir', 'tafsīr', 'tafseer'], definition: 'Explanation or interpretation of the Qur’an.' },
];

const BY_SPELLING = new Map<string, GlossaryEntry>(
  TAFSIR_GLOSSARY.flatMap((entry) => entry.spellings.map((spelling) => [spelling.toLocaleLowerCase('en-US'), entry])),
);
const WORD = /[\p{L}\p{M}\p{N}_]+(?:['’][\p{L}\p{M}\p{N}_]+)*/gu;

export interface GlossaryTextPart {
  text: string;
  entry?: GlossaryEntry;
}

/** Match whole Latin-script words only; callers skip Arabic-script runs. */
export function splitGlossaryTerms(text: string): GlossaryTextPart[] {
  const parts: GlossaryTextPart[] = [];
  let last = 0;
  for (const match of text.matchAll(WORD)) {
    const index = match.index!;
    const spelling = match[0]!.replace(/’/g, "'").toLocaleLowerCase('en-US');
    const entry = BY_SPELLING.get(spelling) ?? BY_SPELLING.get(spelling.replace(/'/g, '’'));
    if (!entry) continue;
    if (index > last) parts.push({ text: text.slice(last, index) });
    parts.push({ text: match[0]!, entry });
    last = index + match[0]!.length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts.length ? parts : [{ text }];
}
