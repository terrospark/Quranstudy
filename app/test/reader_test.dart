import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/features/reader/domain/display_text.dart';
import 'package:jariya/features/reader/domain/models.dart';
import 'package:jariya/features/reader/domain/mushaf_layout.dart';
import 'package:jariya/features/reader/ui/reader_screen.dart';
import 'package:jariya/features/reader/ui/verse_tile.dart';
import 'package:jariya/features/reader/ui/word_sheet.dart';

import 'helpers/fakes.dart';
import 'helpers/test_app.dart';

void main() {
  group('models', () {
    test('parse verse JSON and keep Quran text exactly', () {
      final v = Verse.fromJson({
        'id': 1,
        'verse_key': '1:1',
        'verse_number': 1,
        'text_uthmani': sampleAyahText,
        'page_number': 1,
        'juz_number': 1,
        'words': [
          {
            'position': 1,
            'char_type_name': 'word',
            'text_uthmani': 'بِسْمِ',
            'audio_url': 'https://verses.quran.com/wbw/001_001_001.mp3',
            'line_number': 2,
            'page_number': 1,
            'translation': {'text': 'In (the) name', 'language_name': 'english'},
            'transliteration': {'text': "bis'mi", 'language_name': 'english'},
          },
        ],
        'translations': [
          {'resource_id': 20, 'text': 'In the Name of Allah'},
        ],
      });
      expect(v.textUthmani, sampleAyahText);
      expect(v.chapter, 1);
      expect(v.words.single.translation.text, 'In (the) name');
      expect(v.words.single.isWord, isTrue);
      expect(v.translations.single.resourceId, 20);
    });

    test('tolerate missing fields', () {
      final v = Verse.fromJson({'verse_key': '2:255'});
      expect(v.words, isEmpty);
      expect(v.textUthmani, '');
    });

    test('juz verse count', () {
      const j = Juz(number: 30, verseMapping: {78: '1-40', 79: '1-46'});
      expect(j.versesCount, 86);
    });
  });

  test('translationForDisplay hides footnote markup only', () {
    expect(
      translationForDisplay('Guidance for the righteous<sup foot_note="1">1</sup>.'),
      'Guidance for the righteous.',
    );
  });

  test('mushafLines groups words by line number in order', () {
    final verses = [sampleVerse(1, 1), sampleVerse(1, 2)];
    final lines = mushafLines(verses);
    expect(lines, hasLength(1));
    expect(lines.single.map((w) => w.location), ['1:1:1', '1:1:2', '1:2:1', '1:2:2']);
  });

  testWidgets('tapping a word opens the word-by-word sheet', (tester) async {
    final overrides = await testOverrides();
    await tester.pumpWidget(wrap(Scaffold(body: VerseTile(verse: sampleVerse(1, 1))), overrides));
    expect(find.textContaining('In the Name of Allah'), findsOneWidget);
    await tester.tap(find.text('بِسْمِ'));
    await tester.pumpAndSettle();
    expect(find.byType(WordSheet), findsOneWidget);
    expect(find.text('In (the) name'), findsNWidgets(2)); // grid + sheet
    expect(find.text('Hear it'), findsOneWidget);
  });

  testWidgets('reader screen lists verses and switches to Mushaf view', (tester) async {
    final overrides = await testOverrides();
    await tester.pumpWidget(wrap(const ReaderScreen(chapterId: 1), overrides));
    await tester.pumpAndSettle();
    expect(find.text('سُورَةُ الفاتحة'), findsOneWidget);
    expect(find.byType(VerseTile), findsWidgets);
    await tester.tap(find.byTooltip('Mushaf page'));
    await tester.pumpAndSettle();
    expect(find.byType(VerseTile), findsNothing);
    expect(find.text('1'), findsWidgets); // page number footer
    await tester.tap(find.byTooltip('Verse by verse'));
    await tester.pumpAndSettle();
    expect(find.byType(VerseTile), findsWidgets);
  });
}
