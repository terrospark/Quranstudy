import 'dart:math';

import 'package:jariya/features/lessons/domain/lesson_models.dart';

class PracticeQuestion {
  const PracticeQuestion({required this.answer, required this.options});
  final LessonItem answer;

  /// Shuffled options, always including [answer].
  final List<LessonItem> options;
}

/// One question per lesson item ("which one is Alif?") with up to 3 options.
List<PracticeQuestion> buildPractice(Lesson lesson, {Random? random, int optionCount = 3}) {
  final rng = random ?? Random();
  final questions = <PracticeQuestion>[];
  for (final item in lesson.items) {
    final others = lesson.items.where((i) => i.id != item.id).toList()..shuffle(rng);
    final options = [item, ...others.take(optionCount - 1)]..shuffle(rng);
    questions.add(PracticeQuestion(answer: item, options: options));
  }
  return questions..shuffle(rng);
}

/// Stars for a finished practice: 3 with no mistakes, 2 with up to two, otherwise 1.
/// Finishing always earns at least one star: effort is rewarded.
int starsFor(int mistakes) => mistakes == 0 ? 3 : (mistakes <= 2 ? 2 : 1);
