import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/features/reader/data/reader_providers.dart';
import 'package:jariya/features/today/domain/reading_estimate.dart';
import 'package:jariya/features/daily_portion/domain/daily_portion_controller.dart';

/// 'about 1 minute' / 'about N minutes'.
String estimateLabel(int minutes) => 'about $minutes ${minutes == 1 ? 'minute' : 'minutes'}';

/// Minutes to read what is left of today's daily portion. Counts the words of the
/// undone ayahs; until the text has loaded (or if it cannot), assumes 10 words an ayah.
final dailyPortionRemainingMinutesProvider = Provider<int>((ref) {
  final portion = ref.watch(dailyPortionControllerProvider).value?.portion;
  if (portion == null) return 1;
  final remainingKeys = {
    for (final k in portion.keys)
      if (!portion.isDone(k)) k,
  };
  final fallback = portion.remaining * 10;
  final chapters = {for (final k in remainingKeys) int.parse(k.split(':').first)};
  var words = 0;
  for (final c in chapters) {
    final verses = ref.watch(chapterVersesProvider(c)).value;
    if (verses == null) return readingMinutes(fallback);
    for (final v in verses) {
      if (remainingKeys.contains(v.verseKey)) words += v.words.where((w) => w.isWord).length;
    }
  }
  return readingMinutes(words);
});
