import 'dart:async';

import 'package:jariya/features/audio/data/audio_engine.dart';
import 'package:jariya/features/reader/data/content_repository.dart';
import 'package:jariya/features/reader/domain/models.dart';

class FakeAudioEngine implements AudioEngine {
  final loaded = <String>[];
  final _completed = StreamController<void>.broadcast();
  double speed = 1;
  bool playing = false;

  /// Simulate the current track finishing.
  Future<void> finishTrack() async {
    _completed.add(null);
    await Future<void>.delayed(Duration.zero);
    await Future<void>.delayed(Duration.zero);
  }

  @override
  Future<void> load(String url) async => loaded.add(url);
  @override
  Future<void> play() async => playing = true;
  @override
  Future<void> pause() async => playing = false;
  @override
  Future<void> stop() async => playing = false;
  @override
  Future<void> setSpeed(double s) async => speed = s;
  @override
  Stream<void> get completed => _completed.stream;
  @override
  Future<void> dispose() => _completed.close();
}

const sampleAyahText = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ';

Verse sampleVerse(int chapter, int n, {int page = 1}) => Verse(
  id: chapter * 1000 + n,
  verseKey: '$chapter:$n',
  verseNumber: n,
  textUthmani: sampleAyahText,
  pageNumber: page,
  juzNumber: 1,
  words: [
    Word(
      position: 1,
      charType: 'word',
      textUthmani: 'بِسْمِ',
      translation: const WordText('In (the) name', 'english'),
      transliteration: const WordText(
        'bis'
            'mi',
        'english',
      ),
      audioUrl: 'https://audio.test/wbw/$chapter-$n-1.mp3',
      pageNumber: page,
      lineNumber: 2,
      location: '$chapter:$n:1',
    ),
    Word(
      position: 2,
      charType: 'end',
      textUthmani: '١',
      translation: const WordText('(1)', 'english'),
      transliteration: const WordText('', 'english'),
      audioUrl: null,
      pageNumber: page,
      lineNumber: 2,
      location: '$chapter:$n:2',
    ),
  ],
  translations: const [
    VerseTranslation(
      resourceId: 20,
      text: 'In the Name of Allah',
      resourceName: 'Saheeh',
    ),
  ],
);

class FakeContentRepository implements ContentRepository {
  int audioCalls = 0;

  @override
  Future<List<Chapter>> chapters({String language = 'en'}) async => const [
    Chapter(
      id: 1,
      nameSimple: 'Al-Fatihah',
      nameArabic: 'الفاتحة',
      translatedName: 'The Opener',
      versesCount: 7,
      revelationPlace: 'makkah',
      firstPage: 1,
      bismillahPre: false,
    ),
    Chapter(
      id: 112,
      nameSimple: 'Al-Ikhlas',
      nameArabic: 'الإخلاص',
      translatedName: 'Sincerity',
      versesCount: 4,
      revelationPlace: 'makkah',
      firstPage: 604,
      bismillahPre: true,
    ),
  ];

  @override
  Future<List<Juz>> juzs() async => [
    const Juz(number: 1, verseMapping: {1: '1-7', 2: '1-141'}),
  ];

  @override
  Future<VersePage> chapterVerses(
    int chapter, {
    int page = 1,
    int? translationId,
    String language = 'en',
  }) async => VersePage([
    for (var i = 1; i <= 3; i++) sampleVerse(chapter, i),
  ], const Pagination(currentPage: 1, nextPage: null, totalPages: 1));

  @override
  Future<List<Verse>> pageVerses(
    int page, {
    int? translationId,
    String language = 'en',
  }) async => [for (var i = 1; i <= 3; i++) sampleVerse(1, i, page: page)];

  @override
  Future<Verse> verse(
    String key, {
    int? translationId,
    String language = 'en',
  }) async {
    final parts = key.split(':').map(int.parse).toList();
    return sampleVerse(parts[0], parts[1]);
  }

  @override
  Future<List<TranslationResource>> translations({
    String language = 'en',
  }) async => const [
    TranslationResource(
      id: 20,
      name: 'Saheeh International',
      authorName: 'Saheeh International',
      languageName: 'english',
    ),
    TranslationResource(
      id: 131,
      name: 'The Clear Quran',
      authorName: 'Dr. Mustafa Khattab',
      languageName: 'english',
    ),
  ];

  @override
  Future<List<Reciter>> reciters({String language = 'en'}) async => const [
    Reciter(id: 7, name: 'Mishari Rashid al-`Afasy', style: null),
  ];

  @override
  Future<List<AyahAudio>> chapterAudio(int reciterId, int chapter) async {
    audioCalls++;
    return [
      for (var i = 1; i <= 4; i++)
        AyahAudio(
          verseKey: '$chapter:$i',
          url: 'https://audio.test/$reciterId/$chapter/$i.mp3',
        ),
    ];
  }
}
