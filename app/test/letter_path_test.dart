import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/features/account/data/auth_service.dart';
import 'package:jariya/features/audio/domain/audio_controller.dart';
import 'package:jariya/features/kids/domain/letter_path.dart';
import 'package:jariya/features/kids/ui/kids_screens.dart';
import 'package:jariya/features/lessons/data/lesson_repository.dart';
import 'package:jariya/features/lessons/domain/lesson_models.dart';

import 'helpers/fakes.dart';
import 'helpers/test_app.dart';

class RecordingAudio extends AudioController {
  final played = <int>[];

  @override
  Future<void> playChapter(
    int chapter, {
    String? fromVerseKey,
    String? toVerseKey,
    int repeatEach = 1,
    bool loopRange = false,
  }) async {
    played.add(chapter);
    state = state.copyWith(status: AudioStatus.playing, chapter: chapter);
  }

  // ignore: use_setters_to_change_properties, test helper that pushes a state.
  void emit(AudioState s) => state = s;
}

LessonCatalog _catalog() => LessonCatalog(
  units: [
    LessonUnit(
      id: 'letters',
      title: 'Letters',
      description: '',
      lessons: [
        for (var l = 1; l <= 2; l++)
          Lesson(
            id: 'letters.$l',
            title: 'Lesson $l',
            description: '',
            items: [
              for (var i = 0; i < (l == 1 ? 7 : 5); i++)
                LessonItem(id: 'l$l-$i', glyph: 'ا', name: 'N$l-$i', transliteration: 't$l$i'),
            ],
          ),
      ],
    ),
  ],
);

class _Repo extends FakeLessonRepository {
  _Repo(this.catalogValue);
  final LessonCatalog catalogValue;
  @override
  Future<LessonCatalog> catalog() async => catalogValue;
}

void main() {
  group('letterPath', () {
    test('marks starred lessons done, then one next, then locked', () {
      final path = letterPath(_catalog(), {'letters.1': 3});
      expect(path, hasLength(12));
      expect(path.take(7).every((s) => s.state == LetterStepState.done), isTrue);
      expect(path[7].state, LetterStepState.next);
      expect(path[7].lessonId, 'letters.2');
      expect(path.skip(8).every((s) => s.state == LetterStepState.locked), isTrue);
      expect(letterOfTheDay(path)!.item.id, 'l2-0');
    });

    test('first letter is next with no stars', () {
      final path = letterPath(_catalog(), {});
      expect(path.first.state, LetterStepState.next);
      expect(letterOfTheDay(path)!.item.id, 'l1-0');
    });

    test('all lessons starred: the last letter is the letter of the day', () {
      final path = letterPath(_catalog(), {'letters.1': 1, 'letters.2': 3});
      expect(path.every((s) => s.state == LetterStepState.done), isTrue);
      expect(letterOfTheDay(path)!.item.id, 'l2-4');
    });

    test('empty catalog has no path and no letter', () {
      final path = letterPath(const LessonCatalog(units: []), {});
      expect(path, isEmpty);
      expect(letterOfTheDay(path), isNull);
    });
  });

  test('kidsSurahFor rotates daily from 2026-01-01', () {
    expect(kidsSurahFor(DateTime(2026)), kidsSurahs[0]);
    expect(kidsSurahFor(DateTime(2026, 1, 2, 23)), kidsSurahs[1]);
    expect(kidsSurahFor(DateTime(2026, 1, 17)), kidsSurahs[0]);
  });

  group('KidsHomeScreen', () {
    // 2026-01-04 -> kidsSurahs[3] == 112 (Al-Ikhlas in the fake chapters).
    final day = DateTime(2026, 1, 4, 9);

    Future<RecordingAudio> pump(
      WidgetTester tester, {
      LessonRepository? lessons,
      Map<String, Object> prefs = const {'account.activeLearnerId': 'c1'},
    }) async {
      tester.view.physicalSize = const Size(1080, 2400);
      addTearDown(tester.view.resetPhysicalSize);
      final audio = RecordingAudio();
      final overrides = await testOverrides(
        prefs: prefs,
        auth: FakeAuthService(
          user: const AuthUser(id: 'u1', email: 'p@example.org'),
        ),
        accounts: parentWithChild(),
        lessons: lessons ?? _Repo(_catalog()),
        now: day,
        extra: [audioControllerProvider.overrideWith(() => audio)],
      );
      await tester.pumpWidget(wrap(const KidsHomeScreen(), overrides));
      await tester.pumpAndSettle();
      return audio;
    }

    testWidgets('shows stars, letter of the day, path and listen card', (tester) async {
      final repo = _Repo(_catalog())..stars['letters.1'] = 3;
      await pump(tester, lessons: repo);
      expect(find.text('3 stars'), findsOneWidget);
      expect(find.text('Grown-ups'), findsOneWidget);
      expect(find.text('Letter of the day'), findsOneWidget);
      expect(find.text('N2-0'), findsOneWidget);
      expect(find.text('Sounds like “t20”'), findsOneWidget);
      expect(find.text('Your letter path'), findsOneWidget);
      expect(find.text('Listen and repeat'), findsOneWidget);
      expect(find.text('Al-Ikhlas'), findsOneWidget);
      expect(
        tester.getSize(find.byKey(const Key('letterTile'))).shortestSide,
        greaterThanOrEqualTo(120),
      );
    });

    testWidgets('all letters done shows the last letter', (tester) async {
      final repo = _Repo(_catalog())
        ..stars['letters.1'] = 3
        ..stars['letters.2'] = 2;
      await pump(tester, lessons: repo);
      expect(find.text('N2-4'), findsOneWidget);
      expect(find.text('All letters done'), findsOneWidget);
    });

    testWidgets('empty catalog hides the letter card and path', (tester) async {
      await pump(tester, lessons: _Repo(const LessonCatalog(units: [])));
      expect(find.text('Letter of the day'), findsNothing);
      expect(find.text('Your letter path'), findsNothing);
      expect(find.text('Listen and repeat'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('Grown-ups opens the parent gate', (tester) async {
      await pump(tester);
      await tester.tap(find.text('Grown-ups'));
      await tester.pumpAndSettle();
      expect(find.text('Continue'), findsOneWidget);
    });

    testWidgets('trace shows a coming soon message', (tester) async {
      await pump(tester);
      await tester.tap(find.byTooltip('Tracing coming soon'));
      await tester.pump();
      expect(find.text('Tracing coming soon'), findsWidgets);
      expect(find.byType(SnackBar), findsOneWidget);
    });

    testWidgets('play starts the daily surah and dots fill as it finishes', (tester) async {
      final semantics = tester.ensureSemantics();
      final audio = await pump(tester);
      expect(find.bySemanticsLabel(RegExp('0 of 3 listens today')), findsOneWidget);
      await tester.tap(find.byTooltip('Play Al-Ikhlas'));
      await tester.pumpAndSettle();
      expect(audio.played, [kidsSurahFor(day)]);
      expect(find.byTooltip('Pause'), findsOneWidget);
      audio.emit(const AudioState(chapter: 112));
      await tester.pumpAndSettle();
      expect(find.bySemanticsLabel(RegExp('1 of 3 listens today')), findsOneWidget);
      semantics.dispose();
    });

    testWidgets('an error does not fill a dot', (tester) async {
      final semantics = tester.ensureSemantics();
      final audio = await pump(tester);
      await tester.tap(find.byTooltip('Play Al-Ikhlas'));
      await tester.pumpAndSettle();
      audio.emit(const AudioState(status: AudioStatus.error, chapter: 112, errorMessage: 'x'));
      await tester.pumpAndSettle();
      expect(find.bySemanticsLabel(RegExp('0 of 3 listens today')), findsOneWidget);
      semantics.dispose();
    });

    testWidgets('child-mode buttons are at least 56 px', (tester) async {
      await pump(tester);
      for (final finder in [
        find.byKey(const Key('grownUps')),
        find.byKey(const Key('starsChip')),
        find.byTooltip('Tracing coming soon'),
        find.byTooltip('Hear the letter'),
        find.byTooltip('Play Al-Ikhlas'),
      ]) {
        final size = tester.getSize(finder);
        expect(size.height, greaterThanOrEqualTo(56), reason: '$finder');
        expect(size.width, greaterThanOrEqualTo(56), reason: '$finder');
      }
    });
  });
}
