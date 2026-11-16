import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/features/reader/data/reader_providers.dart';
import 'package:jariya/features/reader/domain/models.dart';
import 'package:jariya/features/reader/ui/surah_list_screen.dart';

import '../helpers/test_app.dart';

Future<void> _pump(WidgetTester tester) async {
  tester.view
    ..physicalSize = const Size(390, 844)
    ..devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final overrides = [
    ...await testOverrides(),
    chaptersProvider.overrideWith(
      (ref) async => [
        for (var i = 1; i <= 114; i++)
          Chapter(
            id: i,
            nameSimple: 'Surah $i',
            nameArabic: 'س',
            translatedName: 'T$i',
            versesCount: 7,
            revelationPlace: 'makkah',
            firstPage: i,
            bismillahPre: true,
          ),
      ],
    ),
    juzsProvider.overrideWith(
      (ref) async => [
        for (var i = 1; i <= 30; i++) Juz(number: i, verseMapping: {i: '1-7'}),
      ],
    ),
  ];
  await tester.pumpWidget(wrap(const SurahListScreen(), overrides));
  await tester.pumpAndSettle();
}

double _offset(WidgetTester tester) =>
    tester.state<ScrollableState>(find.byType(Scrollable).first).position.pixels;

void main() {
  testWidgets('Surah/Juz switcher stays pinned and tappable after scrolling', (tester) async {
    await _pump(tester);
    await tester.drag(find.byType(CustomScrollView), const Offset(0, -1500));
    await tester.pumpAndSettle();
    expect(find.text('Juz'), findsOneWidget);
    expect(tester.getTopLeft(find.text('Juz')).dy, lessThan(200));
    await tester.tap(find.text('Juz'));
    await tester.pumpAndSettle();
    expect(find.text('Juz 1'), findsOneWidget);
  });

  testWidgets('swiping switches between lists and each keeps its own position', (tester) async {
    await _pump(tester);
    await tester.drag(find.byType(CustomScrollView), const Offset(0, -1500));
    await tester.pumpAndSettle();
    final surahOffset = _offset(tester);
    expect(surahOffset, greaterThan(1000));

    await tester.fling(find.byType(CustomScrollView), const Offset(-300, 0), 1500);
    await tester.pumpAndSettle();
    expect(find.text('Juz 1'), findsOneWidget);
    expect(_offset(tester), lessThan(surahOffset));

    await tester.fling(find.byType(CustomScrollView), const Offset(300, 0), 1500);
    await tester.pumpAndSettle();
    expect(find.text('Surah 1'), findsNothing);
    expect(_offset(tester), closeTo(surahOffset, 1));
  });

  testWidgets(
    'macOS: Surah and Juz keep separate offsets',
    variant: TargetPlatformVariant.only(TargetPlatform.macOS),
    (tester) async {
      await _pump(tester);
      await tester.drag(find.byType(CustomScrollView), const Offset(0, -1500));
      await tester.pumpAndSettle();
      final surahOffset = _offset(tester);
      expect(surahOffset, greaterThan(1000));

      await tester.tap(find.text('Juz'));
      await tester.pumpAndSettle();
      expect(find.text('Juz 1'), findsOneWidget);
      expect(_offset(tester), lessThan(surahOffset));

      await tester.tap(find.text('Surah'));
      await tester.pumpAndSettle();
      expect(find.text('Surah 1'), findsNothing);
      expect(_offset(tester), closeTo(surahOffset, 1));
    },
  );
}
