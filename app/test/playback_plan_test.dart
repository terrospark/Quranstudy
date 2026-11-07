import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/features/audio/domain/playback_plan.dart';

List<int> drain(PlaybackPlan plan, {int max = 50}) {
  final out = <int>[plan.index];
  var p = plan.next();
  while (p != null && out.length < max) {
    out.add(p.index);
    p = p.next();
  }
  return out;
}

void main() {
  test('plays a surah once, in order', () {
    expect(drain(const PlaybackPlan(length: 4)), [0, 1, 2, 3]);
  });

  test('repeats each ayah N times', () {
    expect(drain(const PlaybackPlan(length: 2, repeatEach: 3)), [
      0,
      0,
      0,
      1,
      1,
      1,
    ]);
  });

  test('repeat forever (0) never advances', () {
    expect(drain(const PlaybackPlan(length: 3, repeatEach: 0), max: 5), [
      0,
      0,
      0,
      0,
      0,
    ]);
  });

  test('plays only the chosen range', () {
    const p = PlaybackPlan(length: 7, rangeStart: 2, rangeEnd: 4, index: 2);
    expect(drain(p), [2, 3, 4]);
  });

  test('loops a range', () {
    const p = PlaybackPlan(
      length: 7,
      rangeStart: 1,
      rangeEnd: 2,
      index: 1,
      loopRange: true,
      repeatEach: 2,
    );
    expect(drain(p, max: 10), [1, 1, 2, 2, 1, 1, 2, 2, 1, 1]);
  });

  test('jumpTo clamps into the range and resets repetitions', () {
    const p = PlaybackPlan(
      length: 7,
      rangeStart: 2,
      rangeEnd: 4,
      index: 3,
      repetition: 1,
    );
    expect(p.jumpTo(10).index, 4);
    expect(p.jumpTo(0).index, 2);
    expect(p.jumpTo(3).repetition, 0);
  });

  test('validity check', () {
    expect(const PlaybackPlan(length: 3).isValid, isTrue);
    expect(
      const PlaybackPlan(
        length: 3,
        rangeStart: 2,
        rangeEnd: 1,
        index: 2,
      ).isValid,
      isFalse,
    );
  });
}
