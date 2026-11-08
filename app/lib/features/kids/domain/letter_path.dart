import 'package:jariya/features/kids/ui/kids_screens.dart' show kidsSurahs;
import 'package:jariya/features/lessons/domain/lesson_models.dart';

enum LetterStepState { done, next, locked }

class LetterStep {
  const LetterStep({required this.item, required this.lessonId, required this.state});
  final LessonItem item;
  final String lessonId;
  final LetterStepState state;
}

/// The letters unit as a path: starred lessons are done, the first item of the first
/// unstarred lesson is next, everything after it is locked.
List<LetterStep> letterPath(LessonCatalog catalog, Map<String, int> stars) {
  final unit = catalog.units.where((u) => u.id == 'letters').firstOrNull;
  if (unit == null) return const [];
  final steps = <LetterStep>[];
  var nextTaken = false;
  for (final lesson in unit.lessons) {
    final done = (stars[lesson.id] ?? 0) > 0;
    for (final item in lesson.items) {
      final state = done
          ? LetterStepState.done
          : (!nextTaken ? LetterStepState.next : LetterStepState.locked);
      nextTaken = nextTaken || state == LetterStepState.next;
      steps.add(LetterStep(item: item, lessonId: lesson.id, state: state));
    }
  }
  return steps;
}

/// The next letter to learn; the last letter when all are done; null for an empty path.
LetterStep? letterOfTheDay(List<LetterStep> path) {
  if (path.isEmpty) return null;
  return path.where((s) => s.state == LetterStepState.next).firstOrNull ?? path.last;
}

/// One short surah per day, rotating through [kidsSurahs] from 1 January 2026.
int kidsSurahFor(DateTime day) {
  final days = DateTime.utc(day.year, day.month, day.day).difference(DateTime.utc(2026)).inDays;
  return kidsSurahs[days % kidsSurahs.length];
}
