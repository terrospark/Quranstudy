import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/features/wird/domain/wird_controller.dart';

/// Reader location for a wird key such as `2:255`.
String readerPathForKey(String key) {
  final p = key.split(':');
  return '/read/surah/${p[0]}?verse=${p[1]}';
}

/// Where "Continue reading" goes: the first undone ayah of today's wird portion
/// (the last one when the portion is finished). `null` when there is no portion.
final continueReadingPathProvider = Provider<String?>((ref) {
  final portion = ref.watch(wirdControllerProvider).value?.portion;
  if (portion == null) return null;
  final to = portion.keys.isEmpty ? portion.to : portion.keys.last;
  final next = portion.keys.where((k) => !portion.isDone(k)).firstOrNull ?? to;
  return readerPathForKey(next);
});
