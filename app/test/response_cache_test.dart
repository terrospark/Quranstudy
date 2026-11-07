import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/core/network/response_cache.dart';

void main() {
  var now = DateTime(2026, 11, 7);
  DateTime clock() => now;

  test('never keeps content longer than 7 days', () async {
    final cache = MemoryResponseCache(now: clock);
    await cache.put('k', {'a': 1}, const Duration(days: 30));
    now = now.add(const Duration(days: 7));
    expect(await cache.get('k'), isNull);
  });

  test('serves entries until they expire', () async {
    now = DateTime(2026, 11, 7);
    final cache = MemoryResponseCache(now: clock);
    await cache.put('k', {'a': 1}, const Duration(hours: 1));
    now = now.add(const Duration(minutes: 59));
    expect((await cache.get('k'))!.body, {'a': 1});
    now = now.add(const Duration(minutes: 1));
    expect(await cache.get('k'), isNull);
  });

  test('file cache purges expired entries from disk', () async {
    now = DateTime(2026, 11, 7);
    final dir = await Directory.systemTemp.createTemp('jariya_cache');
    addTearDown(() => dir.delete(recursive: true));
    final cache = FileResponseCache(dir, now: clock);
    await cache.put('/v1/content/chapters', {
      'chapters': <Object>[],
    }, const Duration(days: 1));
    await cache.put('/v1/content/juzs', {
      'juzs': <Object>[],
    }, const Duration(days: 9));
    expect(dir.listSync(), hasLength(2));
    now = now.add(const Duration(days: 7, seconds: 1));
    await cache.purgeExpired();
    expect(dir.listSync(), isEmpty);
  });
}
