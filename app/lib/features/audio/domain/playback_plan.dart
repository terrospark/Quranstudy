/// Pure, testable rules for ayah playback: repeat each ayah N times (0 = forever),
/// play a range of ayahs, and optionally loop the range.
class PlaybackPlan {
  const PlaybackPlan({
    required this.length,
    this.rangeStart = 0,
    int? rangeEnd,
    this.repeatEach = 1,
    this.loopRange = false,
    this.index = 0,
    this.repetition = 0,
  }) : rangeEnd = rangeEnd ?? length - 1,
       assert(length > 0, 'nothing to play'),
       assert(repeatEach >= 0, 'repeatEach must be >= 0');

  /// Number of ayahs available (e.g. the whole surah).
  final int length;
  final int rangeStart;
  final int rangeEnd;

  /// How many times each ayah is played. 0 means repeat forever.
  final int repeatEach;
  final bool loopRange;
  final int index;

  /// 0-based count of how many times the current ayah has already been played.
  final int repetition;

  bool get isValid =>
      rangeStart >= 0 &&
      rangeEnd < length &&
      rangeStart <= rangeEnd &&
      index >= rangeStart &&
      index <= rangeEnd;

  PlaybackPlan copyWith({
    int? rangeStart,
    int? rangeEnd,
    int? repeatEach,
    bool? loopRange,
    int? index,
    int? repetition,
  }) => PlaybackPlan(
    length: length,
    rangeStart: rangeStart ?? this.rangeStart,
    rangeEnd: rangeEnd ?? this.rangeEnd,
    repeatEach: repeatEach ?? this.repeatEach,
    loopRange: loopRange ?? this.loopRange,
    index: index ?? this.index,
    repetition: repetition ?? this.repetition,
  );

  /// The state after the current ayah finishes, or null when playback should stop.
  PlaybackPlan? next() {
    if (repeatEach == 0 || repetition + 1 < repeatEach) {
      return copyWith(repetition: repetition + 1);
    }
    if (index < rangeEnd) return copyWith(index: index + 1, repetition: 0);
    if (loopRange) return copyWith(index: rangeStart, repetition: 0);
    return null;
  }

  /// Jump to a specific ayah (clamped into the range) and restart its repetitions.
  PlaybackPlan jumpTo(int i) =>
      copyWith(index: i.clamp(rangeStart, rangeEnd), repetition: 0);
}
