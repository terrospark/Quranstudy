import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/palettes.dart';
import 'package:jariya/core/noor/tokens.dart';
import 'package:jariya/core/noor/widgets.dart';
import 'package:jariya/features/account/data/auth_service.dart';
import 'package:jariya/features/audio/domain/audio_controller.dart';
import 'package:jariya/features/audio/domain/word_timing.dart';
import 'package:jariya/features/daily_portion/domain/daily_portion_models.dart';
import 'package:jariya/features/hifz/data/hifz_repository.dart';
import 'package:jariya/features/reader/data/content_repository.dart';
import 'package:jariya/features/reader/domain/models.dart';
import 'package:jariya/features/reader/ui/reader_screen.dart';
import 'package:jariya/features/reader/ui/verse_tile.dart';
import 'package:jariya/features/reader/ui/word_sheet.dart';

import 'helpers/fakes.dart';
import 'helpers/test_app.dart';

void main() {
  Future<(List<Override>, FakeDailyPortionRepository)> setup({
    FakeAudioEngine? engine,
    List<String> portion = const ['1:1', '1:2'],
    List<String> done = const ['1:2'],
    Map<String, Object> prefs = const {},
    ContentRepository? content,
    HifzRepository? hifz,
  }) async {
    final dailyPortion = FakeDailyPortionRepository()
      ..settings = const DailyPortionSettings(unit: DailyPortionUnit.ayahs, amount: 2)
      ..portionKeys = portion
      ..doneKeys.addAll(done);
    final overrides = await testOverrides(
      prefs: {'onboarding.status': 'skipped', ...prefs},
      auth: FakeAuthService(
        user: const AuthUser(id: 'u1', email: 'a@example.org'),
      ),
      accounts: adultWithProfile(),
      dailyPortion: dailyPortion,
      ayahEngine: engine,
      content: content,
      hifz: hifz,
    );
    return (overrides, dailyPortion);
  }

  void phone(WidgetTester tester) {
    tester.view.physicalSize = const Size(1170, 2400);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
  }

  testWidgets('word tap opens the Noor word sheet', (tester) async {
    phone(tester);
    final (o, _) = await setup();
    await tester.pumpWidget(wrap(const ReaderScreen(chapterId: 1), o));
    await tester.pumpAndSettle();
    await tester.tap(find.text('بِسْمِ').first);
    await tester.pumpAndSettle();
    expect(find.byType(WordSheet), findsOneWidget);
    expect(find.text('WORD 1 · AYAH 1:1'), findsOneWidget);
    expect(find.text('In (the) name'), findsWidgets);
    expect(find.text('Hear it'), findsOneWidget);
    expect(find.text('Word data from Quran Foundation'), findsOneWidget);
  });

  testWidgets('done button only inside the portion, calls markDone, shows Done', (tester) async {
    phone(tester);
    final (o, dailyPortion) = await setup();
    await tester.pumpWidget(wrap(const ReaderScreen(chapterId: 1), o));
    await tester.pumpAndSettle();
    // 1:1 pending, 1:2 done, 1:3 outside the portion.
    expect(find.byTooltip('Mark ayah done'), findsOneWidget);
    expect(find.byTooltip('Done'), findsOneWidget);
    await tester.tap(find.byTooltip('Mark ayah done'));
    await tester.pumpAndSettle();
    expect(dailyPortion.doneKeys, contains('1:1'));
    expect(find.byTooltip('Done'), findsNWidgets(2));
    expect(find.byTooltip('Mark ayah done'), findsNothing);
  });

  testWidgets('ayah block has no action row', (tester) async {
    phone(tester);
    final (o, _) = await setup();
    await tester.pumpWidget(wrap(const ReaderScreen(chapterId: 1), o));
    await tester.pumpAndSettle();
    expect(find.byTooltip('Play from this ayah'), findsNothing);
    expect(find.byTooltip('Repeat this ayah'), findsNothing);
  });

  testWidgets('daily portion check meets the 44 px touch target', (tester) async {
    phone(tester);
    final (o, _) = await setup();
    await tester.pumpWidget(wrap(const ReaderScreen(chapterId: 1), o));
    await tester.pumpAndSettle();
    final size = tester.getSize(find.byTooltip('Mark ayah done').first);
    expect(size.width, greaterThanOrEqualTo(44));
    expect(size.height, greaterThanOrEqualTo(44));
  });

  testWidgets('ayah number opens the actions sheet', (tester) async {
    phone(tester);
    final engine = FakeAudioEngine();
    final (o, _) = await setup(engine: engine);
    await tester.pumpWidget(wrap(const ReaderScreen(chapterId: 1), o));
    await tester.pumpAndSettle();
    await tester.tap(find.bySemanticsLabel('Ayah 1, actions'));
    await tester.pumpAndSettle();
    expect(find.text('Ayah 1:1'), findsOneWidget);
    expect(find.text('Play from here'), findsOneWidget);
    expect(find.text('Repeat this ayah'), findsOneWidget);
    expect(find.textContaining('Memorization:'), findsWidgets);
    await tester.tap(find.text('Play from here'));
    await tester.pumpAndSettle();
    expect(engine.loaded, contains('https://audio.test/7/1/1.mp3'));
  });

  testWidgets('Repeat this ayah plays the same ayah again', (tester) async {
    phone(tester);
    final engine = FakeAudioEngine();
    final (o, _) = await setup(engine: engine);
    await tester.pumpWidget(wrap(const ReaderScreen(chapterId: 1), o));
    await tester.pumpAndSettle();
    await tester.tap(find.bySemanticsLabel('Ayah 1, actions'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Repeat this ayah'));
    await tester.pumpAndSettle();
    const url = 'https://audio.test/7/1/1.mp3';
    expect(engine.loaded, [url]);
    await tester.runAsync(engine.finishTrack);
    await tester.pumpAndSettle();
    expect(engine.loaded, [url, url]);
  });

  testWidgets('a failed memorization save shows a snackbar', (tester) async {
    phone(tester);
    final hifz = FakeHifzRepository()..failNext = true;
    final (o, _) = await setup(hifz: hifz);
    await tester.pumpWidget(wrap(const ReaderScreen(chapterId: 1), o));
    await tester.pumpAndSettle();
    await tester.tap(find.bySemanticsLabel('Ayah 1, actions'));
    await tester.pumpAndSettle();
    await tester.tap(find.textContaining('Memorization:'));
    await tester.pumpAndSettle();
    expect(find.text('Could not save. Try again.'), findsOneWidget);
  });

  testWidgets('signed-out sheet hides learner actions', (tester) async {
    phone(tester);
    final o = await testOverrides(prefs: {'onboarding.status': 'skipped'});
    await tester.pumpWidget(wrap(const ReaderScreen(chapterId: 1), o));
    await tester.pumpAndSettle();
    await tester.tap(find.bySemanticsLabel('Ayah 1, actions'));
    await tester.pumpAndSettle();
    expect(find.text('Play from here'), findsOneWidget);
    expect(find.textContaining('Memorization:'), findsNothing);
    expect(find.text('Mark done'), findsNothing);
  });

  testWidgets('playing word is highlighted', (tester) async {
    phone(tester);
    final engine = FakeAudioEngine();
    final (o, _) = await setup(engine: engine);
    final base = sampleVerse(1, 1);
    Word word(int i) => Word(
      position: i,
      charType: 'word',
      textUthmani: 'كلمة',
      translation: const WordText('word', 'english'),
      transliteration: const WordText('kalima', 'english'),
      audioUrl: null,
      pageNumber: 1,
      lineNumber: 1,
      location: '1:1:$i',
    );
    final verse = Verse(
      id: base.id,
      verseKey: '1:1',
      verseNumber: 1,
      textUthmani: base.textUthmani,
      pageNumber: 1,
      juzNumber: 1,
      words: [word(1), word(2), base.words.last],
      translations: base.translations,
    );
    await tester.pumpWidget(wrap(Scaffold(body: VerseTile(verse: verse)), o));
    await tester.pumpAndSettle();
    final container = ProviderScope.containerOf(tester.element(find.byType(VerseTile)));
    await tester.runAsync(() async {
      await container.read(audioControllerProvider.notifier).playChapter(1);
      await engine.emitPosition(const Duration(milliseconds: 700));
    });
    await tester.pumpAndSettle();
    Color? fill(String key) =>
        (tester.widget<AnimatedContainer>(find.byKey(Key(key))).decoration! as BoxDecoration).color;
    final noor = jariyaPalette(JariyaFamily.noor, Brightness.dark);
    // A clearly visible accent pill on the current word, not a faint grey.
    expect(fill('word-1:1:2'), verseHighlight(noor).word);
    expect(verseHighlight(noor).word, noor.accent.withValues(alpha: 0.26));
    expect(fill('word-1:1:1'), const Color(0x00000000));
  });

  test('highlight stays visible in every theme variant', () {
    for (final f in JariyaFamily.values) {
      for (final b in Brightness.values) {
        final t = jariyaPalette(f, b);
        final h = verseHighlight(t);
        final pill = Color.alphaBlend(h.word, t.bg);
        final band = Color.alphaBlend(h.band, t.bg);
        // The pill must stand out from the page (non-text contrast) and the ink on it stays readable.
        expect(_contrast(pill, t.bg), greaterThanOrEqualTo(1.25), reason: '$f $b pill vs bg');
        expect(_contrast(t.ink, pill), greaterThanOrEqualTo(7), reason: '$f $b ink on pill');
        expect(_contrast(band, t.bg), greaterThanOrEqualTo(1.08), reason: '$f $b band vs bg');
      }
    }
  });

  testWidgets('the memorization pill item is hidden in Mushaf mode', (tester) async {
    phone(tester);
    final (o, _) = await setup();
    await tester.pumpWidget(wrap(const ReaderScreen(chapterId: 1), o));
    await tester.pumpAndSettle();
    final memo = find.descendant(
      of: find.byType(PillBar),
      matching: find.byTooltip(RegExp('^Memorization:')),
    );
    expect(memo, findsOneWidget);
    await tester.tap(find.byTooltip('Mushaf view'));
    await tester.pumpAndSettle();
    expect(memo, findsNothing);
    await tester.tap(find.byTooltip('Verse view'));
    await tester.pumpAndSettle();
    expect(memo, findsOneWidget);
  });

  testWidgets('a failed done tap shows a snackbar', (tester) async {
    phone(tester);
    final (o, dailyPortion) = await setup(done: const []);
    dailyPortion.failNext = Exception('down');
    await tester.pumpWidget(wrap(const ReaderScreen(chapterId: 1), o));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Mark ayah done').first);
    await tester.pumpAndSettle();
    expect(find.text('Could not save. Try again.'), findsOneWidget);
  });

  testWidgets('audio options sheet sets repeat to forever', (tester) async {
    phone(tester);
    final (o, _) = await setup();
    await tester.pumpWidget(wrap(const ReaderScreen(chapterId: 1), o));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Play'));
    await tester.pumpAndSettle();
    final container = ProviderScope.containerOf(tester.element(find.byType(ReaderScreen)));
    expect(container.read(audioControllerProvider).plan, isNotNull);
    await tester.tap(find.byTooltip('Audio options'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('∞'));
    await tester.pumpAndSettle();
    expect(container.read(audioControllerProvider).plan!.repeatEach, 0);
    await tester.tap(find.text('0.75x'));
    await tester.pumpAndSettle();
    expect(container.read(audioControllerProvider).speed, 0.75);
  });

  testWidgets('long press on play opens the audio options sheet', (tester) async {
    phone(tester);
    final (o, _) = await setup();
    await tester.pumpWidget(wrap(const ReaderScreen(chapterId: 1), o));
    await tester.pumpAndSettle();
    await tester.longPress(find.byTooltip('Play'));
    await tester.pumpAndSettle();
    expect(find.text('Loop range'), findsOneWidget);
  });

  testWidgets('12-word verse at font scale 2.0 on 320 px wide has no overflow', (tester) async {
    tester.view.physicalSize = const Size(960, 2400);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    final (o, _) = await setup(prefs: {'reader.fontScale': 2.0});
    final base = sampleVerse(1, 1);
    final verse = Verse(
      id: base.id,
      verseKey: '1:1',
      verseNumber: 1,
      textUthmani: base.textUthmani,
      pageNumber: 1,
      juzNumber: 1,
      words: [
        for (var i = 1; i <= 12; i++)
          Word(
            position: i,
            charType: 'word',
            textUthmani: 'ٱلرَّحْمَـٰنِ',
            translation: const WordText('the Most Gracious, the Most Merciful', 'english'),
            transliteration: const WordText('ar-rahmani', 'english'),
            audioUrl: null,
            pageNumber: 1,
            lineNumber: 1,
            location: '1:1:$i',
          ),
        const Word(
          position: 13,
          charType: 'end',
          textUthmani: '١',
          translation: WordText('(1)', 'english'),
          transliteration: WordText('', 'english'),
          audioUrl: null,
          pageNumber: 1,
          lineNumber: 1,
          location: '1:1:13',
        ),
      ],
      translations: base.translations,
    );
    await tester.pumpWidget(
      wrap(
        Scaffold(
          body: SingleChildScrollView(child: VerseTile(verse: verse)),
        ),
        o,
      ),
    );
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    // The text-size setting is applied: 27 x 2.0 on the Amiri words.
    final sizes = tester
        .widgetList<Text>(find.text('ٱلرَّحْمَـٰنِ'))
        .map((t) => t.style!.fontSize)
        .toSet();
    expect(sizes, {54.0});
  });

  group('header and follow-along scroll', () {
    void shortPhone(WidgetTester tester) {
      tester.view.physicalSize = const Size(1200, 900);
      tester.view.devicePixelRatio = 3;
      addTearDown(tester.view.reset);
    }

    Finder tile(String key) =>
        find.byWidgetPredicate((w) => w is VerseTile && w.verse.verseKey == key);

    bool onScreen(WidgetTester tester, String key) {
      final f = tile(key);
      if (f.evaluate().isEmpty) return false;
      final r = tester.getRect(f);
      return r.top < 300 && r.bottom > 0;
    }

    Future<ProviderContainer> startPlaying(WidgetTester tester, FakeAudioEngine engine) async {
      final (o, _) = await setup(engine: engine);
      await tester.pumpWidget(wrap(const ReaderScreen(chapterId: 1), o));
      await tester.pumpAndSettle();
      final container = ProviderScope.containerOf(tester.element(find.byType(ReaderScreen)));
      await tester.runAsync(() => container.read(audioControllerProvider.notifier).playChapter(1));
      await tester.pumpAndSettle();
      return container;
    }

    testWidgets('header shows the surah name in the mockup style', (tester) async {
      phone(tester);
      final (o, _) = await setup();
      await tester.pumpWidget(wrap(const ReaderScreen(chapterId: 1), o));
      await tester.pumpAndSettle();
      expect(find.text('سُورَةُ الفاتحة'), findsOneWidget);
      expect(find.byTooltip('Mushaf page'), findsOneWidget);
      expect(find.byTooltip('Close'), findsOneWidget);
    });

    testWidgets('header buttons meet the 44 px touch target', (tester) async {
      phone(tester);
      final (o, _) = await setup();
      await tester.pumpWidget(wrap(const ReaderScreen(chapterId: 1), o));
      await tester.pumpAndSettle();
      for (final t in ['Close', 'Mushaf page']) {
        final size = tester.getSize(find.byTooltip(t));
        expect(size.width, greaterThanOrEqualTo(44), reason: t);
        expect(size.height, greaterThanOrEqualTo(44), reason: t);
      }
    });

    testWidgets('list follows the playing ayah', (tester) async {
      shortPhone(tester);
      final engine = FakeAudioEngine();
      await startPlaying(tester, engine);
      expect(onScreen(tester, '1:3'), isFalse);
      for (var i = 0; i < 2; i++) {
        await tester.runAsync(engine.finishTrack);
        await tester.pumpAndSettle();
      }
      expect(onScreen(tester, '1:3'), isTrue);
    });

    testWidgets('manual scroll pauses following', (tester) async {
      shortPhone(tester);
      final engine = FakeAudioEngine();
      await startPlaying(tester, engine);
      await tester.drag(find.byType(VerseTile).first, const Offset(0, -30));
      await tester.pumpAndSettle();
      final before = tester.getTopLeft(tile('1:1')).dy;
      await tester.pump(const Duration(seconds: 1));
      await tester.runAsync(engine.finishTrack);
      await tester.pumpAndSettle();
      expect(tester.getTopLeft(tile('1:1')).dy, before);
      expect(onScreen(tester, '1:3'), isFalse);
      await tester.pump(const Duration(seconds: 4));
      await tester.runAsync(engine.finishTrack);
      await tester.pumpAndSettle();
      expect(onScreen(tester, '1:3'), isTrue);
    });

    group('word follow', () {
      Future<(FakeAudioEngine, ProviderContainer)> longAyah(WidgetTester tester) async {
        final engine = FakeAudioEngine();
        final base = sampleVerse(1, 1);
        final words = [
          for (var i = 1; i <= 40; i++)
            Word(
              position: i,
              charType: 'word',
              textUthmani: 'كلمة',
              translation: const WordText('word', 'english'),
              transliteration: const WordText('kalima', 'english'),
              audioUrl: null,
              pageNumber: 1,
              lineNumber: 1,
              location: '1:1:$i',
            ),
          base.words.last,
        ];
        final verse = Verse(
          id: base.id,
          verseKey: '1:1',
          verseNumber: 1,
          textUthmani: base.textUthmani,
          pageNumber: 1,
          juzNumber: 1,
          words: words,
          translations: base.translations,
        );
        final (o, _) = await setup(engine: engine, content: _LongAyahContent(verse));
        shortPhone(tester);
        await tester.pumpWidget(wrap(const ReaderScreen(chapterId: 1), o));
        await tester.pumpAndSettle();
        final container = ProviderScope.containerOf(tester.element(find.byType(ReaderScreen)));
        await tester.runAsync(
          () => container.read(audioControllerProvider.notifier).playChapter(1),
        );
        await tester.pumpAndSettle();
        return (engine, container);
      }

      bool inViewport(WidgetTester tester, String key) {
        final r = tester.getRect(find.byKey(Key(key)));
        return r.top >= 0 && r.bottom <= 300;
      }

      testWidgets('a late word is scrolled into view', (tester) async {
        final (engine, _) = await longAyah(tester);
        expect(inViewport(tester, 'word-1:1:40'), isFalse);
        await tester.runAsync(() => engine.emitPosition(const Duration(milliseconds: 19600)));
        await tester.pumpAndSettle();
        expect(inViewport(tester, 'word-1:1:40'), isTrue);
      });

      testWidgets('a recent manual scroll keeps the list still', (tester) async {
        final (engine, _) = await longAyah(tester);
        await tester.drag(find.byKey(const Key('word-1:1:1')), const Offset(0, -30));
        await tester.pumpAndSettle();
        final before = tester.getTopLeft(find.byKey(const Key('word-1:1:1'))).dy;
        await tester.pump(const Duration(seconds: 1));
        await tester.runAsync(() => engine.emitPosition(const Duration(milliseconds: 19600)));
        await tester.pumpAndSettle();
        expect(tester.getTopLeft(find.byKey(const Key('word-1:1:1'))).dy, before);
        expect(inViewport(tester, 'word-1:1:40'), isFalse);
      });
    });

    testWidgets('play button glows only when effects are on', (tester) async {
      phone(tester);
      final (o, _) = await setup();
      await tester.pumpWidget(wrap(const ReaderScreen(chapterId: 1), o));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('pill-glow')), findsOneWidget);
    });

    for (final (label, highContrast, reduceGlass) in [
      ('high contrast', true, false),
      ('Reduce glass', false, true),
    ]) {
      testWidgets('$label: no play glow, but the verse highlight still fades', (tester) async {
        phone(tester);
        tester.platformDispatcher.accessibilityFeaturesTestValue = FakeAccessibilityFeatures(
          highContrast: highContrast,
        );
        addTearDown(tester.platformDispatcher.clearAccessibilityFeaturesTestValue);
        final (o, _) = await setup(prefs: {'jariya.reduceGlass': reduceGlass});
        await tester.pumpWidget(wrap(const ReaderScreen(chapterId: 1), o));
        await tester.pumpAndSettle();
        expect(find.byKey(const Key('pill-glow')), findsNothing);
        final band = tester.widget<AnimatedContainer>(
          find
              .descendant(
                of: find.byType(VerseTile).first,
                matching: find.byType(AnimatedContainer),
              )
              .first,
        );
        expect(band.duration, NoorMotion.highlight);
      });
    }

    testWidgets('no glow when effects are off', (tester) async {
      phone(tester);
      final (o, _) = await setup(prefs: {'jariya.effects.v2': false});
      await tester.pumpWidget(wrap(const ReaderScreen(chapterId: 1), o));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('pill-glow')), findsNothing);
    });
  });
}

/// One 40-word ayah with a timing segment per word (0.5 s each).
class _LongAyahContent extends FakeContentRepository {
  _LongAyahContent(this.longVerse);
  final Verse longVerse;

  @override
  Future<VersePage> chapterVerses(
    int chapter, {
    int page = 1,
    int? translationId,
    String language = 'en',
  }) async =>
      VersePage([longVerse], const Pagination(currentPage: 1, nextPage: null, totalPages: 1));

  @override
  Future<List<AyahAudio>> chapterAudio(int reciterId, int chapter) async => [
    AyahAudio(
      verseKey: '1:1',
      url: 'https://audio.test/$reciterId/$chapter/1.mp3',
      segments: [
        for (var i = 1; i <= 40; i++)
          WordSegment(
            position: i,
            start: Duration(milliseconds: (i - 1) * 500),
            end: Duration(milliseconds: i * 500),
          ),
      ],
    ),
  ];
}

double _contrast(Color a, Color b) {
  final hi = a.computeLuminance() > b.computeLuminance() ? a : b;
  final lo = identical(hi, a) ? b : a;
  return (hi.computeLuminance() + 0.05) / (lo.computeLuminance() + 0.05);
}
