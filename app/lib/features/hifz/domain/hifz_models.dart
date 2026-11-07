enum AyahStatus {
  newAyah('new', 'New'),
  learning('learning', 'Learning'),
  memorized('memorized', 'Memorized');

  AyahStatus(this.wire, this.label);
  final String wire;
  final String label;

  static AyahStatus fromWire(String? v) =>
      values.firstWhere((e) => e.wire == v, orElse: () => AyahStatus.newAyah);

  /// Tapping an ayah cycles new → learning → memorized → new.
  AyahStatus get next => values[(index + 1) % values.length];
}

class AyahProgress {
  const AyahProgress({
    required this.verseKey,
    required this.chapter,
    required this.juz,
    required this.status,
    this.nextReviewOn,
  });

  factory AyahProgress.fromJson(Map<String, dynamic> j) => AyahProgress(
    verseKey: j['verse_key'] as String,
    chapter: (j['chapter'] as num).toInt(),
    juz: (j['juz'] as num).toInt(),
    status: AyahStatus.fromWire(j['status'] as String? ?? 'memorized'),
    nextReviewOn: j['next_review_on'] as String?,
  );

  final String verseKey;
  final int chapter;
  final int juz;
  final AyahStatus status;
  final String? nextReviewOn;
}

class ProgressCount {
  const ProgressCount({
    required this.key,
    required this.learning,
    required this.memorized,
    this.lastReviewedAt,
  });
  final int key;
  final int learning;
  final int memorized;

  /// When any ayah in this group was last reviewed (null when never).
  final DateTime? lastReviewedAt;
}

class HifzSummary {
  const HifzSummary({required this.chapters, required this.juzs});
  final Map<int, ProgressCount> chapters;
  final Map<int, ProgressCount> juzs;

  int get totalMemorized => chapters.values.fold(0, (s, c) => s + c.memorized);
}
