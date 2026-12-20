import {
  attachFloatingMarks,
  arabicCountHints,
  cleanText,
  countHints,
  dropUnmatchedBrackets,
  fixAyn,
  fixEnglish,
  fixTranslit,
  holdsBasmala,
  parseHisnFile,
  quranSpans,
  spellingFold,
  splitBracketedNote,
  stripWrappingParens,
  stripWrappingQuotes,
} from '../../../../scripts/hisn/transform';
import { MUSHAF_BISMILLAH, bismillahForScript } from '../../reader/basmala';
import { HISN } from '../hisn.generated';
import { normaliseForCompare } from '../arabicFold';

describe('cleanText', () => {
  it('strips the BOM and control characters, collapses whitespace and trims', () => {
    expect(cleanText('\uFEFF a\nb \u0007')).toBe('a b');
  });

  it('makes a title with a raw newline one line (chapter 126)', () => {
    expect(cleanText('What to say when you feel frightened: \r\n')).toBe('What to say when you feel frightened:');
    expect(cleanText('a\r\n\tb')).toBe('a b');
  });
});

describe('fixTranslit', () => {
  it('writes the source’s AA as ʿayn', () => {
    expect(fixTranslit('AAala')).toBe('ʿala');
    expect(fixTranslit('samAAahu wa-aAAoothu')).toBe('samʿahu wa-aʿoothu');
  });

  it('changes nothing else', () => {
    expect(fixTranslit('Allahu akbar')).toBe('Allahu akbar');
  });

  it('makes an empty transliteration null', () => {
    expect(fixTranslit('')).toBeNull();
    expect(fixTranslit(null)).toBeNull();
  });
});

describe('stripWrappingQuotes', () => {
  it('removes (( )) that wrap the whole string', () => {
    expect(stripWrappingQuotes('((x))')).toBe('x');
    expect(stripWrappingQuotes('((x)).')).toBe('x.');
  });

  it('leaves quotes that do not wrap the whole string', () => {
    expect(stripWrappingQuotes('a ((x)) b')).toBe('a ((x)) b');
    expect(stripWrappingQuotes('((a)) b ((c))')).toBe('((a)) b ((c))');
  });
});

describe('stripWrappingParens', () => {
  it('removes ( ) that wrap the whole string, keeping punctuation outside it', () => {
    expect(stripWrappingParens('(All praise is for Allah.)')).toBe('All praise is for Allah.');
    expect(stripWrappingParens('(Wear anew).')).toBe('Wear anew.');
    expect(stripWrappingParens('(Wear anew.).')).toBe('Wear anew.');
    expect(stripWrappingParens('( اللَّهُمَّ لَكَ الْحَمْدُ )')).toBe('اللَّهُمَّ لَكَ الْحَمْدُ');
  });

  it('drops a full stop stranded just inside the opening bracket', () => {
    expect(stripWrappingParens('(.الْحَمْدُ للَّهِ )')).toBe('الْحَمْدُ للَّهِ');
  });

  it('keeps brackets whose "(" closes before the end', () => {
    const s = '(He starts with his right foot), then says: ((Bismillah))';
    expect(stripWrappingParens(s)).toBe(s);
    expect(stripWrappingParens('(a) and (b)')).toBe('(a) and (b)');
  });

  it('keeps inner brackets of a wrapped string', () => {
    expect(stripWrappingParens('(O Allah (the Exalted), forgive me.)')).toBe('O Allah (the Exalted), forgive me.');
  });

  it('leaves (( )) quotation marks, unbalanced and unwrapped strings alone', () => {
    expect(stripWrappingParens('((x))')).toBe('((x))');
    expect(stripWrappingParens('(a (b)')).toBe('(a (b)');
    expect(stripWrappingParens('plain')).toBe('plain');
    expect(stripWrappingParens('()')).toBe('()');
  });
});

describe('splitBracketedNote', () => {
  it('unwraps the first of two back-to-back groups and puts the second on its own line', () => {
    expect(splitBracketedNote('(Wear anew.)(shaheed: One who dies.)')).toBe('Wear anew.\n(shaheed: One who dies.)');
  });

  it('leaves anything other than exactly two whole groups alone', () => {
    expect(splitBracketedNote('(a)(b)(c)')).toBe('(a)(b)(c)');
    expect(splitBracketedNote('(a) and (b)')).toBe('(a) and (b)');
    expect(splitBracketedNote('((a))(b)')).toBe('((a))(b)');
    expect(splitBracketedNote('plain')).toBe('plain');
  });
});

describe('attachFloatingMarks', () => {
  it('puts a damma typed before its letter back on the letter', () => {
    expect(attachFloatingMarks('دعاء ُلبْس الثوب')).toBe('دعاء لُبْس الثوب');
    expect(attachFloatingMarks('أو ُ غلب على أمره')).toBe('أو غُلب على أمره');
  });

  it('leaves marks already on their letters alone', () => {
    expect(attachFloatingMarks('الْحَمْدُ لِلَّهِ')).toBe('الْحَمْدُ لِلَّهِ');
  });
});

describe('quranSpans', () => {
  it('returns the contents of each ﴿…﴾ in order', () => {
    expect(quranSpans('قال ﴿ابة﴾ ثم ﴿جيم﴾')).toEqual(['ابة', 'جيم']);
  });

  it('runs an unclosed ﴿ to the end of the string', () => {
    expect(quranSpans('قال ﴿ابة)).')).toEqual(['ابة)).']);
  });

  it('finds nothing in text without ﴿', () => {
    expect(quranSpans('سبحان الله')).toEqual([]);
  });
});

describe('normaliseForCompare', () => {
  it('ignores harakat, shadda and hamza seats', () => {
    expect(normaliseForCompare('إِنَّا')).toBe(normaliseForCompare('انا'));
  });

  it('ignores tatweel, punctuation, spaces and ayah separators', () => {
    expect(normaliseForCompare('عِنْـــدَهُ، * قال.')).toBe(normaliseForCompare('عنده قال'));
  });

  it('folds alif forms, alif maqsura and ta marbuta', () => {
    expect(normaliseForCompare('ٱلأإآ')).toBe('الااا');
    expect(normaliseForCompare('على')).toBe(normaliseForCompare('علي'));
    expect(normaliseForCompare('رحمة')).toBe(normaliseForCompare('رحمه'));
  });
});

describe('countHints', () => {
  it('reads the numbers the English states', () => {
    expect(countHints('Recite seven times')).toEqual([7]);
    expect(countHints('three times after Fajr')).toEqual([3]);
    expect(countHints('(once)')).toEqual([1]);
    expect(countHints('say it twice, then thrice')).toEqual([2, 3]);
    expect(countHints('100 times a day, or 33 times')).toEqual([100, 33]);
    expect(countHints('ten times')).toEqual([10]);
  });

  it('reads compound numbers whole (thirty-three is 33, not 3)', () => {
    expect(countHints('Allah is the greatest.(thirty-three times) Allah is the greatest.(thirty-four times)')).toEqual([33, 34]);
  });

  it('reads a number written against "times" (49:2)', () => {
    expect(countHints('(7times)')).toEqual([7]);
  });

  it('reads sixty to ninety', () => {
    expect(countHints('more than seventy times a day')).toEqual([70]);
    expect(countHints('sixty-six times, ninety-nine times')).toEqual([66, 99]);
  });

  it('finds nothing when no number is stated', () => {
    expect(countHints('O Allah, forgive me')).toEqual([]);
  });
});

describe('arabicCountHints', () => {
  it('reads a bare accusative count, with or without brackets', () => {
    expect(arabicCountHints('أَسْتَغْفِرُ اللَّهَ (ثَلاَثَاً) اللَّهُمَّ')).toEqual([3]);
    expect(arabicCountHints('قَدِيرٌ [ثلاثاً]، اللَّهُمَّ')).toEqual([3]);
    expect(arabicCountHints('بُكْرَةً وَأَصِيلاً)) ثَلاثاً ((أَعُوذُ')).toEqual([3]);
  });

  it('reads a number before مرة / مرات / مرار', () => {
    expect(arabicCountHints('(سَبْعَ مَرّاتٍ)')).toEqual([7]);
    expect(arabicCountHints('(عشرَ مرَّات)')).toEqual([10]);
    expect(arabicCountHints('عَشْرَ مِرَارٍ')).toEqual([10]);
    expect(arabicCountHints('(مائةَ مرَّةٍ إذا أصبحَ)')).toEqual([100]);
    expect(arabicCountHints('مِائَةُ مَرَّةٍ')).toEqual([100]);
    expect(arabicCountHints('أَكْثَرَ مِنْ سَبْعِينَ مَرَّةٍ')).toEqual([70]);
  });

  it('reads once, twice and compound numbers', () => {
    expect(arabicCountHints('(مرَّةً واحدةً عندَ الكَسَلِ)')).toEqual([1]);
    expect(arabicCountHints('مَرَّتَيْنِ')).toEqual([2]);
    expect(arabicCountHints('(ثلاثاً وثلاثين) ... (أربعاً وثلاثينَ)')).toEqual([33, 34]);
  });

  it('finds nothing when no count is stated', () => {
    expect(arabicCountHints('اللَّهُمَّ اغْفِرْ لِي')).toEqual([]);
    expect(arabicCountHints('أَرْبَعَةَ أَنْفُسٍ')).toEqual([]);
  });
});

describe('fixAyn', () => {
  it('writes the source’s AA as ʿ in English', () => {
    expect(fixAyn('AAaishah went round the KaAAbah, two rakAAah')).toBe('ʿAishah went round the Kaʿbah, two rakʿah');
  });

  it('keeps the capital of a name that begins with ʿayn', () => {
    expect(fixAyn('AAabdullah Ibn AAumar and AAamr Ibn Al-AAas; Ibn AAabbas at AAarafah')).toBe(
      'ʿAbdullah Ibn ʿUmar and ʿAmr Ibn Al-ʿAs; Ibn ʿAbbas at ʿArafah',
    );
  });

  it('leaves a transliterated word that begins with ʿayn in lower case', () => {
    expect(fixAyn('hayya AAalas-salah, AAabduhu, AAamalan')).toBe('hayya ʿalas-salah, ʿabduhu, ʿamalan');
  });

  it('spells ʿAishah one way', () => {
    expect(fixAyn("Aaishah said; 'Aa.ishah said")).toBe('ʿAishah said; ʿAishah said');
  });
});

describe('fixEnglish', () => {
  it('spells surah the app’s way, not the source’s soorah', () => {
    expect(fixEnglish('The following three Soorahs should be recited')).toBe('The following three Surahs should be recited');
    expect(fixEnglish('the last two verses of soorat Al-Baqarah; a Soorah, the soorah')).toBe(
      'the last two verses of Surah Al-Baqarah; a Surah, the Surah',
    );
  });

  it('still writes ʿayn', () => {
    expect(fixEnglish('AAaishah recited soorat Al-Kahf')).toBe('ʿAishah recited Surah Al-Kahf');
  });

  it('leaves a word that only holds those letters alone', () => {
    expect(fixEnglish('wanoorahu, ojoorahuma')).toBe('wanoorahu, ojoorahuma');
  });

  it('names the prayers as the rest of the app does', () => {
    expect(fixEnglish("once after Zuhr, 'Asr and 'Ishaa prayers and thrice after the Fajr and Maghrib prayers")).toBe(
      'once after Dhuhr, Asr and Isha prayers and thrice after the Fajr and Maghrib prayers',
    );
  });

  it('spells Ayat al-Kursi one way', () => {
    expect(fixEnglish('to recite Aayat ul-Kursee after each prayer')).toBe('to recite Ayat al-Kursi after each prayer');
    expect(fixEnglish('the recitation of ayat Al-kursiyy and the last two verses')).toBe('the recitation of Ayat al-Kursi and the last two verses');
  });

  it('writes Allah, as the rest of the book’s English does', () => {
    expect(fixEnglish('O Allaah, place light; I seek Allaah’s forgiveness')).toBe('O Allah, place light; I seek Allah’s forgiveness');
  });

  it('leaves words to be said aloud as the source wrote their sounds', () => {
    const said = "Allaahu Akbar, Subhaanallaah, Laa ilaaha illallaah, (sal-Allaahu 'alayhe wa sallam)";
    expect(fixEnglish(said)).toBe(said);
  });
});

it('the book’s English spells the prayers, Ayat al-Kursi and Allah one way', () => {
  const english = HISN.flatMap((c) => [c.titleEn, ...c.items.flatMap((i) => i.parts.map((p) => ('en' in p ? p.en : '')))]).join('\n');
  expect(english).not.toMatch(/\bZuhr\b|'Ishaa\b|'Asr\b|\bAllaah\b|Kursee|kursiyy|\bAayat\b/);
  expect(english).toMatch(/after Dhuhr, Asr and Isha prayers/);
  expect(english.match(/Ayat al-Kursi/g)).toHaveLength(2);
});

it('no English in the book spells surah as soorah', () => {
  const english = HISN.flatMap((c) => [c.titleEn, ...c.items.flatMap((i) => i.parts.map((p) => ('en' in p ? p.en : '')))]).join('\n');
  expect(english).not.toMatch(/\bsoora[ht]s?\b/i);
  expect(english).toMatch(/\bSurahs?\b/);
});

describe('dropUnmatchedBrackets', () => {
  it('drops a closer whose opener was cut off before the part', () => {
    expect(dropUnmatchedBrackets('أَبْدَأُ بِهِ)) فَبَدَأَ وَقَالَ: ((لاَ إِلَهَ)).')).toBe('أَبْدَأُ بِهِ فَبَدَأَ وَقَالَ: ((لاَ إِلَهَ)).');
    expect(dropUnmatchedBrackets('except You.)')).toBe('except You.');
  });

  it('drops an opener whose closer was cut off after the part', () => {
    expect(dropUnmatchedBrackets('قَالَ: ((اللَّهُمَّ')).toBe('قَالَ: اللَّهُمَّ');
  });

  it('keeps matched brackets', () => {
    expect(dropUnmatchedBrackets('(We return, repent.)')).toBe('(We return, repent.)');
    expect(dropUnmatchedBrackets('(We return, repent.))')).toBe('(We return, repent.)');
  });
});

describe('parseHisnFile', () => {
  it('reads the item array under the title key', () => {
    expect(parseHisnFile('\uFEFF{\r\n\t"Title": \r\n\t[\r\n\t\t{ "ID": 1 }\r\n\t]\r\n}')).toEqual([{ ID: 1 }]);
  });

  it('reads chapter 126’s file, whose title has a raw newline and no closing quote', () => {
    const raw = '\uFEFF{\r\n\t"What to say when you feel frightened: \r\n\t[\r\n\t\t{ "ID": 245, "AR": "((x))" }\r\n\t]\r\n}';
    expect(parseHisnFile(raw)).toEqual([{ ID: 245, AR: '((x))' }]);
  });
});

describe('spellingFold', () => {
  it('matches the book’s spelling of a word to QF’s imlaei spelling', () => {
    expect(spellingFold('السَّمَوَاتِ')).toBe(spellingFold('السَّمَاوَاتِ'));
    expect(spellingFold('يَؤُودُهُ')).toBe(spellingFold('يَئُودُهُ'));
  });

  it('still tells different words apart', () => {
    expect(spellingFold('خَلَقَ')).not.toBe(spellingFold('خُلُقٍ عَظِيمٍ'));
    expect(spellingFold('رَبَّنَا')).not.toBe(spellingFold('رَبُّكُمْ'));
  });
});

describe('holdsBasmala', () => {
  it('finds the basmala however it is written: Uthmani, Hafs face, or plain letters', () => {
    expect(holdsBasmala(MUSHAF_BISMILLAH)).toBe(true);
    expect(holdsBasmala(bismillahForScript('uthmani', 'UthmanicHafs'))).toBe(true);
    expect(holdsBasmala(bismillahForScript('imlaei', 'UthmanicHafs'))).toBe(true);
    // Harakat dropped, as the book's text writes it.
    expect(holdsBasmala(MUSHAF_BISMILLAH.replace(/[\u064B-\u065F\u0670\u0640]/g, ''))).toBe(true);
    expect(holdsBasmala(`(${MUSHAF_BISMILLAH}).`)).toBe(true);
  });

  it('leaves du\u2019a text alone, the ta\u2019awwudh included', () => {
    const taawwudh = HISN.find((c) => c.id === 27)!.items[0]!.parts[0]!;
    expect(taawwudh.kind).toBe('text');
    if (taawwudh.kind === 'text') expect(holdsBasmala(taawwudh.ar)).toBe(false);
    expect(holdsBasmala('')).toBe(false);
  });
});
