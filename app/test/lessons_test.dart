import 'dart:math';

import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/features/lessons/domain/lesson_models.dart';
import 'package:jariya/features/lessons/domain/practice.dart';

const lesson = Lesson(
  id: 'letters.1',
  title: 'Letters',
  description: '',
  items: [
    LessonItem(id: 'a', glyph: 'ا', name: 'Alif', transliteration: 'a'),
    LessonItem(id: 'b', glyph: 'ب', name: 'Ba', transliteration: 'b'),
    LessonItem(id: 't', glyph: 'ت', name: 'Ta', transliteration: 't'),
    LessonItem(id: 'th', glyph: 'ث', name: 'Tha', transliteration: 'th'),
  ],
);

void main() {
  test('one question per item, each with 3 distinct options including the answer', () {
    final qs = buildPractice(lesson, random: Random(1));
    expect(qs.map((q) => q.answer.id).toSet(), {'a', 'b', 't', 'th'});
    for (final q in qs) {
      expect(q.options, hasLength(3));
      expect(q.options, contains(q.answer));
      expect(q.options.map((o) => o.id).toSet(), hasLength(3));
    }
  });

  test('tiny lessons still work', () {
    const one = Lesson(
      id: 'x',
      title: 'x',
      description: '',
      items: [LessonItem(id: 'a', glyph: 'ا', name: 'Alif', transliteration: 'a')],
    );
    expect(buildPractice(one).single.options, hasLength(1));
  });

  test('stars reward effort', () {
    expect(starsFor(0), 3);
    expect(starsFor(2), 2);
    expect(starsFor(9), 1);
  });

  test('catalog parsing and badge labels', () {
    final c = LessonCatalog.fromJson({
      'placeholder': true,
      'units': [
        {
          'id': 'letters',
          'title': 'Letters',
          'lessons': [
            {
              'id': 'letters.1',
              'title': 'L1',
              'items': [
                {'id': 'a', 'glyph': 'ا', 'name': 'Alif', 'transliteration': 'a', 'audio': null},
              ],
            },
          ],
        },
      ],
    });
    expect(c.placeholder, isTrue);
    expect(c.lesson('letters.1')!.items.single.audio, isNull);
    expect(badgeLabel('streak_7'), '7-day streak');
    expect(badgeLabel('unit_letters'), 'All the letters');
  });
}
