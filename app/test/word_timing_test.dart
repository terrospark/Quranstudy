import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/features/audio/domain/word_timing.dart';
import 'package:jariya/features/reader/domain/models.dart';

WordSegment _seg(int p, int s, int e) => WordSegment(
  position: p,
  start: Duration(milliseconds: s),
  end: Duration(milliseconds: e),
);

void main() {
  final segs = [_seg(1, 0, 500), _seg(2, 600, 900), _seg(3, 900, 1500)];

  group('wordAt', () {
    test('returns the word containing the position', () {
      expect(wordAt(segs, Duration.zero), 1);
      expect(wordAt(segs, const Duration(milliseconds: 499)), 1);
      expect(wordAt(segs, const Duration(milliseconds: 900)), 3);
    });
    test('keeps the earlier word through a gap', () {
      expect(wordAt(segs, const Duration(milliseconds: 550)), 1);
    });
    test('keeps the last word after the end', () {
      expect(wordAt(segs, const Duration(seconds: 5)), 3);
    });
    test('null for empty segments', () {
      expect(wordAt(const [], const Duration(seconds: 1)), isNull);
    });
    test('null before the first word', () {
      final s = [_seg(1, 80, 960)];
      expect(wordAt(s, const Duration(milliseconds: 10)), isNull);
    });
  });

  group('AyahAudio.fromJson', () {
    test('parses segments', () {
      final a = AyahAudio.fromJson({
        'verse_key': '1:2',
        'url': 'u',
        'segments': [
          [1, 80, 960],
          [2, 970, 1800],
        ],
      });
      expect(a.segments, hasLength(2));
      expect(a.segments.first.position, 1);
      expect(a.segments.first.start, const Duration(milliseconds: 80));
      expect(a.segments.first.end, const Duration(milliseconds: 960));
    });
    test('missing or null segments are empty', () {
      expect(AyahAudio.fromJson({'verse_key': '1:2', 'url': 'u'}).segments,
          isEmpty);
      expect(
        AyahAudio.fromJson({'verse_key': '1:2', 'url': 'u', 'segments': null})
            .segments,
        isEmpty,
      );
    });
    test('skips malformed entries', () {
      final a = AyahAudio.fromJson({
        'verse_key': '1:2',
        'url': 'u',
        'segments': [
          [1, 'x', 3],
          [1, 2],
          [2, 970, 1800],
        ],
      });
      expect(a.segments, hasLength(1));
      expect(a.segments.single.position, 2);
    });
  });
}
