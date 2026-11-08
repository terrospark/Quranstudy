/// When one word of an ayah is recited within that ayah's audio file.
class WordSegment {
  const WordSegment({
    required this.position,
    required this.start,
    required this.end,
  });

  /// 1-based word position within the ayah.
  final int position;
  final Duration start;
  final Duration end;
}

/// The word being recited at [position]: the last segment that has started.
///
/// [segments] must be sorted by start time. Gaps between words keep the
/// earlier word; before the first word, and for no segments, returns null.
int? wordAt(List<WordSegment> segments, Duration position) {
  int? word;
  for (final s in segments) {
    if (s.start > position) break;
    word = s.position;
  }
  return word;
}
