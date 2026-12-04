import 'dart:async';

import 'package:jariya/core/network/api_client.dart';
import 'package:jariya/features/account/data/account_repository.dart';
import 'package:jariya/features/account/data/auth_service.dart';
import 'package:jariya/features/account/domain/account_models.dart';
import 'package:jariya/features/audio/data/audio_engine.dart';
import 'package:jariya/features/audio/domain/word_timing.dart';
import 'package:jariya/features/daily_portion/data/daily_portion_repository.dart';
import 'package:jariya/features/daily_portion/data/reminders.dart';
import 'package:jariya/features/daily_portion/domain/daily_portion_models.dart';
import 'package:jariya/features/hifz/data/hifz_repository.dart';
import 'package:jariya/features/hifz/domain/hifz_models.dart';
import 'package:jariya/features/lessons/data/lesson_repository.dart';
import 'package:jariya/features/lessons/domain/lesson_models.dart';
import 'package:jariya/features/reader/data/content_repository.dart';
import 'package:jariya/features/reader/domain/models.dart';
import 'package:jariya/features/today/data/reflection_repository.dart';

class FakeAudioEngine implements AudioEngine {
  final loaded = <String>[];
  final _completed = StreamController<void>.broadcast();
  final _position = StreamController<Duration>.broadcast();
  double speed = 1;
  bool playing = false;

  /// Simulate the current track finishing.
  Future<void> finishTrack() async {
    _completed.add(null);
    await Future<void>.delayed(Duration.zero);
    await Future<void>.delayed(Duration.zero);
  }

  /// Simulate the player reporting its playback position.
  Future<void> emitPosition(Duration d) async {
    _position.add(d);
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
  Stream<Duration> get position => _position.stream;
  @override
  Future<void> dispose() async {
    await _completed.close();
    await _position.close();
  }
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
    VerseTranslation(resourceId: 20, text: 'In the Name of Allah', resourceName: 'Saheeh'),
  ],
);

class FakeContentRepository implements ContentRepository {
  /// When false, ayahs carry no word timings.
  bool withSegments = true;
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
  Future<List<Verse>> pageVerses(int page, {int? translationId, String language = 'en'}) async => [
    for (var i = 1; i <= 3; i++) sampleVerse(1, i, page: page),
  ];

  @override
  Future<Verse> verse(String key, {int? translationId, String language = 'en'}) async {
    final parts = key.split(':').map(int.parse).toList();
    return sampleVerse(parts[0], parts[1]);
  }

  @override
  Future<List<TranslationResource>> translations({String language = 'en'}) async => const [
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
          segments: withSegments
              ? const [
                  WordSegment(position: 1, start: Duration.zero, end: Duration(milliseconds: 500)),
                  WordSegment(
                    position: 2,
                    start: Duration(milliseconds: 500),
                    end: Duration(milliseconds: 1000),
                  ),
                ]
              : const [],
        ),
    ];
  }
}

class FakeAuthService implements AuthService {
  FakeAuthService({AuthUser? user})
    : _user = user; // ignore: prefer_initializing_formals, mutable test state
  AuthUser? _user;
  final _changes = StreamController<AuthUser?>.broadcast();
  final signUps = <String>[];

  @override
  AuthUser? get currentUser => _user;
  @override
  Stream<AuthUser?> get changes => _changes.stream;
  @override
  Future<String?> accessToken() async => _user == null ? null : 'token';
  @override
  Future<SignUpResult> signUp(String email, String password) async {
    signUps.add(email);
    return SignUpResult.confirmEmail;
  }

  @override
  Future<void> signIn(String email, String password) async {
    _user = AuthUser(id: 'u1', email: email);
    _changes.add(_user);
  }

  @override
  Future<void> signOut() async {
    _user = null;
    _changes.add(null);
  }

  @override
  Future<void> resetPassword(String email) async {}
}

class FakeAccountRepository implements AccountRepository {
  Account? account;
  final learners = <Learner>[];
  ConsentStatus consent = ConsentStatus.none;
  int consentEmails = 0;

  @override
  Future<MeState> me() async => MeState(
    account: account,
    learners: List.of(learners),
    consent: consent,
    email: 'parent@example.org',
  );

  @override
  Future<void> createAccount({required String role}) async =>
      account = Account(id: 'u1', role: role);

  @override
  Future<Learner> createLearner(NewLearner l) async {
    if (l.kind == 'child' && consent != ConsentStatus.confirmed) {
      throw ApiException(403, 'consent_required', 'Parental consent must be confirmed first');
    }
    final created = Learner(
      id: 'l${learners.length + 1}',
      kind: l.kind,
      nickname: l.nickname,
      ageBand: l.ageBand,
      level: l.level,
      goal: l.goal,
      childMode: l.ageBand == AgeBand.under13,
    );
    learners.add(created);
    return created;
  }

  @override
  Future<Learner> updateLearner(String id, Map<String, Object?> changes) async =>
      learners.firstWhere((l) => l.id == id);
  @override
  Future<void> deleteLearner(String id) async => learners.removeWhere((l) => l.id == id);
  @override
  Future<ConsentStatus> requestConsent() async {
    consentEmails++;
    if (consent != ConsentStatus.confirmed) consent = ConsentStatus.pending;
    return consent;
  }

  @override
  Future<ConsentStatus> consentStatus() async => consent;
  @override
  Future<void> revokeConsent() async {
    consent = ConsentStatus.revoked;
    learners.removeWhere((l) => l.isChild);
  }

  @override
  Future<void> deleteAccount() async {
    account = null;
    learners.clear();
  }

  @override
  Future<Map<String, dynamic>> exportData() async => {'learners': learners.length};
}

class AuthUserFixture {
  const AuthUserFixture();
  AuthUser get user => const AuthUser(id: 'u1', email: 'adult@example.org');
}

class FakeDailyPortionRepository implements DailyPortionRepository {
  DailyPortionSettings? settings;
  final days = <String, int>{};

  /// Today's portion keys (null = no portion). `done` is tracked in [doneKeys].
  List<String>? portionKeys;
  final doneKeys = <String>[];

  /// When set, the next [markDone] throws this.
  Exception? failNext;

  /// Days completed by marking every portion ayah done (like the server's done route).
  final portionCompletedDays = <String>{};

  Set<String> get _completedDays => {
    ...days.entries.where((e) => e.value >= (settings?.amount ?? 1)).map((e) => e.key),
    ...portionCompletedDays,
  };

  DailyPortionState _state(String date) {
    final done = days[date] ?? 0;
    final completed = settings != null && _completedDays.contains(date);
    final completedDays = _completedDays.length;
    return DailyPortionState(
      settings: settings,
      today: DailyPortionToday(date: date, amountDone: done, completed: completed),
      streak: StreakInfo(current: completedDays, longest: completedDays, graceAvailable: true),
      portion: portionKeys == null
          ? null
          : DailyPortionSlice(
              from: portionKeys!.first,
              to: portionKeys!.last,
              keys: portionKeys!,
              total: portionKeys!.length,
              done: List.of(doneKeys),
              remaining: portionKeys!.length - doneKeys.length,
            ),
    );
  }

  @override
  Future<DailyPortionState> markDone(String learnerId, String date, String verseKey) async {
    final err = failNext;
    if (err != null) {
      failNext = null;
      throw err;
    }
    if (!doneKeys.contains(verseKey)) doneKeys.add(verseKey);
    final keys = portionKeys;
    if (keys != null && keys.every(doneKeys.contains)) portionCompletedDays.add(date);
    return _state(date);
  }

  @override
  Future<DailyPortionState> load(String learnerId, String date) async => _state(date);

  @override
  Future<DailyPortionSettings> save(String learnerId, DailyPortionSettings s) async => settings = s;

  /// Like the API, the log response carries no portion.
  @override
  Future<DailyPortionState> log(
    String learnerId,
    String date,
    int amount,
    DailyPortionSettings s,
  ) async {
    days[date] = ((days[date] ?? 0) + amount).clamp(0, 10000);
    final full = _state(date);
    return DailyPortionState(settings: s, today: full.today, streak: full.streak);
  }

  int historyCalls = 0;

  @override
  Future<Map<String, bool>> history(String learnerId, String from, String to) async {
    historyCalls++;
    return {for (final d in _completedDays) d: true};
  }
}

class FakeReminderScheduler implements ReminderScheduler {
  final scheduled = <String, String>{};
  @override
  Future<void> scheduleDaily({
    required String learnerKey,
    required String hhmm,
    required String name,
  }) async => scheduled[learnerKey] = hhmm;
  @override
  Future<void> cancel(String learnerKey) async => scheduled.remove(learnerKey);
}

class FakeHifzRepository implements HifzRepository {
  final ayahs = <String, AyahProgress>{};
  bool failNext = false;
  final reviews = <String, bool>{};

  /// Per-chapter last review time reported by [summary].
  final lastReviewed = <int, DateTime>{};

  @override
  Future<Map<String, AyahProgress>> chapter(String learnerId, int chapter) async => {
    for (final a in ayahs.values.where((a) => a.chapter == chapter)) a.verseKey: a,
  };

  @override
  Future<void> setStatus(
    String learnerId,
    AyahStatus status,
    List<({String verseKey, int juz})> items,
    String date,
  ) async {
    if (failNext) {
      failNext = false;
      throw ApiException(500, 'internal_error', 'boom');
    }
    for (final i in items) {
      ayahs[i.verseKey] = AyahProgress(
        verseKey: i.verseKey,
        chapter: int.parse(i.verseKey.split(':').first),
        juz: i.juz,
        status: status,
        nextReviewOn: status == AyahStatus.memorized ? date : null,
      );
    }
  }

  @override
  Future<List<AyahProgress>> due(String learnerId, String date) async => ayahs.values
      .where(
        (a) =>
            a.status == AyahStatus.memorized &&
            (a.nextReviewOn == null || a.nextReviewOn!.compareTo(date) <= 0),
      )
      .toList();

  @override
  Future<void> review(
    String learnerId,
    String verseKey, {
    required bool good,
    required String date,
  }) async {
    reviews[verseKey] = good;
    lastReviewed[int.parse(verseKey.split(':').first)] = DateTime.utc(2026, 11, 7);
  }

  @override
  Future<HifzSummary> summary(String learnerId) async {
    final chapters = <int, ProgressCount>{};
    for (final a in ayahs.values) {
      final c = chapters[a.chapter];
      chapters[a.chapter] = ProgressCount(
        key: a.chapter,
        learning: (c?.learning ?? 0) + (a.status == AyahStatus.learning ? 1 : 0),
        memorized: (c?.memorized ?? 0) + (a.status == AyahStatus.memorized ? 1 : 0),
        lastReviewedAt: lastReviewed[a.chapter],
      );
    }
    return HifzSummary(chapters: chapters, juzs: const {});
  }
}

/// A signed-in adult with one personal profile.
FakeAccountRepository adultWithProfile() {
  final repo = FakeAccountRepository()..account = const Account(id: 'u1', role: 'learner');
  repo.learners.add(
    const Learner(
      id: 'l1',
      kind: 'self',
      nickname: 'Aisha',
      ageBand: AgeBand.adult,
      level: ReadingLevel.memorizing,
      goal: LearningGoal.memorize,
      childMode: false,
    ),
  );
  return repo;
}

class FakeLessonRepository implements LessonRepository {
  final stars = <String, int>{};
  final badges = <String>[];

  static const sample = LessonCatalog(
    placeholder: true,
    units: [
      LessonUnit(
        id: 'letters',
        title: 'Letters',
        description: 'PLACEHOLDER',
        lessons: [
          Lesson(
            id: 'letters.1',
            title: 'First letters',
            description: '',
            items: [
              LessonItem(id: 'a', glyph: 'ا', name: 'Alif', transliteration: 'a'),
              LessonItem(id: 'b', glyph: 'ب', name: 'Ba', transliteration: 'b'),
              LessonItem(id: 't', glyph: 'ت', name: 'Ta', transliteration: 't'),
            ],
          ),
        ],
      ),
    ],
  );

  @override
  Future<LessonCatalog> catalog() async => sample;

  @override
  Future<LessonProgress> progress(String learnerId) async =>
      LessonProgress(stars: Map.of(stars), badges: List.of(badges));

  @override
  Future<List<String>> complete(String learnerId, String lessonId, int s) async {
    stars[lessonId] = s;
    if (badges.contains('first_lesson')) return [];
    badges.add('first_lesson');
    return ['first_lesson'];
  }
}

/// A parent whose only profile is a child in child mode.
FakeAccountRepository parentWithChild() {
  final repo = FakeAccountRepository()
    ..account = const Account(id: 'u1', role: 'parent')
    ..consent = ConsentStatus.confirmed;
  repo.learners.add(
    const Learner(
      id: 'c1',
      kind: 'child',
      nickname: 'Little star',
      ageBand: AgeBand.under13,
      level: ReadingLevel.cannotRead,
      goal: LearningGoal.learnToRead,
      childMode: true,
    ),
  );
  return repo;
}

class FakeReflectionRepository implements ReflectionRepository {
  FakeReflectionRepository({this.from = '94:5', this.to = '94:6'});
  final String from;
  final String to;

  @override
  Future<({String from, String to})> today(String date) async => (from: from, to: to);
}
