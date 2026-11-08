// Read-only models for Quran Foundation content, as proxied by the Jariya server.
// Text fields are kept exactly as received: never trimmed, normalised or edited.

import 'package:jariya/features/audio/domain/word_timing.dart';

typedef Json = Map<String, dynamic>;

int _int(Object? v, [int fallback = 0]) =>
    v is int ? v : (v is num ? v.toInt() : int.tryParse('$v') ?? fallback);
String _str(Object? v) => v is String ? v : '';
String? _strOrNull(Object? v) => v is String ? v : null;
List<Json> _list(Object? v) => v is List ? v.whereType<Map<String, dynamic>>().toList() : const [];

class Chapter {
  const Chapter({
    required this.id,
    required this.nameSimple,
    required this.nameArabic,
    required this.translatedName,
    required this.versesCount,
    required this.revelationPlace,
    required this.firstPage,
    required this.bismillahPre,
  });

  factory Chapter.fromJson(Json j) => Chapter(
    id: _int(j['id']),
    nameSimple: _str(j['name_simple']),
    nameArabic: _str(j['name_arabic']),
    translatedName: _str((j['translated_name'] as Map?)?['name']),
    versesCount: _int(j['verses_count']),
    revelationPlace: _str(j['revelation_place']),
    firstPage: _int((j['pages'] as List?)?.firstOrNull, 1),
    bismillahPre: j['bismillah_pre'] == true,
  );

  final int id;
  final String nameSimple;
  final String nameArabic;
  final String translatedName;
  final int versesCount;
  final String revelationPlace;
  final int firstPage;
  final bool bismillahPre;
}

class Juz {
  const Juz({required this.number, required this.verseMapping});

  factory Juz.fromJson(Json j) {
    final mapping = <int, String>{};
    final raw = j['verse_mapping'];
    if (raw is Map) {
      raw.forEach((k, v) => mapping[_int(k)] = '$v');
    }
    return Juz(number: _int(j['juz_number']), verseMapping: mapping);
  }

  final int number;

  /// chapter -> "first-last" verse range within this juz.
  final Map<int, String> verseMapping;

  int get versesCount => verseMapping.values.fold(0, (sum, range) {
    final parts = range.split('-').map(int.tryParse).toList();
    if (parts.length != 2 || parts.contains(null)) return sum;
    return sum + parts[1]! - parts[0]! + 1;
  });
}

class WordText {
  const WordText(this.text, this.languageName);
  factory WordText.fromJson(Object? j) =>
      j is Map ? WordText(_str(j['text']), _str(j['language_name'])) : const WordText('', '');
  final String text;
  final String languageName;
}

class Word {
  const Word({
    required this.position,
    required this.charType,
    required this.textUthmani,
    required this.translation,
    required this.transliteration,
    required this.audioUrl,
    required this.pageNumber,
    required this.lineNumber,
    required this.location,
  });

  factory Word.fromJson(Json j) => Word(
    position: _int(j['position']),
    charType: _str(j['char_type_name']),
    textUthmani: _str(j['text_uthmani'] ?? j['text']),
    translation: WordText.fromJson(j['translation']),
    transliteration: WordText.fromJson(j['transliteration']),
    audioUrl: _strOrNull(j['audio_url']),
    pageNumber: _int(j['page_number']),
    lineNumber: _int(j['line_number']),
    location: _str(j['location']),
  );

  final int position;

  /// "word" or "end" (the ayah-number marker).
  final String charType;
  final String textUthmani;
  final WordText translation;
  final WordText transliteration;
  final String? audioUrl;
  final int pageNumber;
  final int lineNumber;
  final String location;

  bool get isWord => charType == 'word';
  bool get isAyahEnd => charType == 'end';
}

class VerseTranslation {
  const VerseTranslation({
    required this.resourceId,
    required this.text,
    required this.resourceName,
  });

  factory VerseTranslation.fromJson(Json j) => VerseTranslation(
    resourceId: _int(j['resource_id']),
    text: _str(j['text']),
    resourceName: _str(j['resource_name']),
  );

  final int resourceId;

  /// May contain <sup> footnote markup from the API; rendered with tags stripped
  /// for display only, never altered in storage.
  final String text;
  final String resourceName;
}

class Verse {
  const Verse({
    required this.id,
    required this.verseKey,
    required this.verseNumber,
    required this.textUthmani,
    required this.pageNumber,
    required this.juzNumber,
    required this.words,
    required this.translations,
  });

  factory Verse.fromJson(Json j) => Verse(
    id: _int(j['id']),
    verseKey: _str(j['verse_key']),
    verseNumber: _int(j['verse_number']),
    textUthmani: _str(j['text_uthmani']),
    pageNumber: _int(j['page_number']),
    juzNumber: _int(j['juz_number']),
    words: _list(j['words']).map(Word.fromJson).toList(),
    translations: _list(j['translations']).map(VerseTranslation.fromJson).toList(),
  );

  final int id;
  final String verseKey;
  final int verseNumber;
  final String textUthmani;
  final int pageNumber;
  final int juzNumber;
  final List<Word> words;
  final List<VerseTranslation> translations;

  int get chapter => int.parse(verseKey.split(':').first);
}

class Pagination {
  const Pagination({required this.currentPage, required this.nextPage, required this.totalPages});
  factory Pagination.fromJson(Object? j) => j is Map
      ? Pagination(
          currentPage: _int(j['current_page'], 1),
          nextPage: j['next_page'] == null ? null : _int(j['next_page']),
          totalPages: _int(j['total_pages'], 1),
        )
      : const Pagination(currentPage: 1, nextPage: null, totalPages: 1);
  final int currentPage;
  final int? nextPage;
  final int totalPages;
}

class VersePage {
  const VersePage(this.verses, this.pagination);
  factory VersePage.fromJson(Json j) => VersePage(
    _list(j['verses']).map(Verse.fromJson).toList(),
    Pagination.fromJson(j['pagination']),
  );
  final List<Verse> verses;
  final Pagination pagination;
}

class TranslationResource {
  const TranslationResource({
    required this.id,
    required this.name,
    required this.authorName,
    required this.languageName,
  });
  factory TranslationResource.fromJson(Json j) => TranslationResource(
    id: _int(j['id']),
    name: _str(j['name']),
    authorName: _str(j['author_name']),
    languageName: _str(j['language_name']),
  );
  final int id;
  final String name;
  final String authorName;
  final String languageName;
}

class Reciter {
  const Reciter({required this.id, required this.name, required this.style});
  factory Reciter.fromJson(Json j) =>
      Reciter(id: _int(j['id']), name: _str(j['reciter_name']), style: _strOrNull(j['style']));
  final int id;
  final String name;
  final String? style;

  String get label => style == null || style!.isEmpty ? name : '$name ($style)';
}

class AyahAudio {
  const AyahAudio({
    required this.verseKey,
    required this.url,
    this.segments = const [],
  });
  factory AyahAudio.fromJson(Json j) => AyahAudio(
    verseKey: _str(j['verse_key']),
    url: _str(j['url']),
    segments: _segments(j['segments']),
  );
  final String verseKey;
  final String url;
  final List<WordSegment> segments;
}

List<WordSegment> _segments(Object? v) {
  if (v is! List) return const [];
  final out = <WordSegment>[];
  for (final e in v) {
    if (e is List && e.length >= 3) {
      final p = e[0];
      final s = e[1];
      final end = e[2];
      if (p is int && s is int && end is int) {
        out.add(
          WordSegment(
            position: p,
            start: Duration(milliseconds: s),
            end: Duration(milliseconds: end),
          ),
        );
      }
    }
  }
  return out;
}
