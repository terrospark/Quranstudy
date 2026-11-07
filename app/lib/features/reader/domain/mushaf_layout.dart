import 'package:jariya/features/reader/domain/models.dart';

/// Groups the words on a Mushaf page into lines using the API's `line_number`,
/// preserving the original word order.
List<List<Word>> mushafLines(List<Verse> verses) {
  final lines = <int, List<Word>>{};
  for (final v in verses) {
    for (final w in v.words) {
      lines.putIfAbsent(w.lineNumber, () => []).add(w);
    }
  }
  final keys = lines.keys.toList()..sort();
  return [for (final k in keys) lines[k]!];
}
