import 'dart:convert';
import 'dart:io';

import 'package:crypto/crypto.dart';

/// Quran Foundation Developer Terms: cached content may be kept at most 7 days.
const maxContentCacheAge = Duration(days: 7);

class CachedResponse {
  const CachedResponse({required this.body, required this.expiresAt});
  final Object? body;
  final DateTime expiresAt;
}

/// Short-lived cache of API responses. NOT a Quran database: every entry expires
/// within [maxContentCacheAge] and is deleted when read after expiry.
abstract class ResponseCache {
  Future<CachedResponse?> get(String key);
  Future<void> put(String key, Object? body, Duration maxAge);
  Future<void> purgeExpired();
  Future<void> clear();
}

Duration clampCacheAge(Duration requested) =>
    requested > maxContentCacheAge ? maxContentCacheAge : requested;

class MemoryResponseCache implements ResponseCache {
  MemoryResponseCache({DateTime Function()? now}) : _now = now ?? DateTime.now;
  final DateTime Function() _now;
  final _entries = <String, CachedResponse>{};

  @override
  Future<CachedResponse?> get(String key) async {
    final e = _entries[key];
    if (e == null) return null;
    if (!e.expiresAt.isAfter(_now())) {
      _entries.remove(key);
      return null;
    }
    return e;
  }

  @override
  Future<void> put(String key, Object? body, Duration maxAge) async {
    final age = clampCacheAge(maxAge);
    if (age <= Duration.zero) return;
    _entries[key] = CachedResponse(body: body, expiresAt: _now().add(age));
  }

  @override
  Future<void> purgeExpired() async =>
      _entries.removeWhere((_, e) => !e.expiresAt.isAfter(_now()));

  @override
  Future<void> clear() async => _entries.clear();
}

/// File-backed cache in the OS cache directory (the OS may also clear it).
class FileResponseCache implements ResponseCache {
  FileResponseCache(this.directory, {DateTime Function()? now})
    : _now = now ?? DateTime.now;

  final Directory directory;
  final DateTime Function() _now;

  File _file(String key) =>
      File('${directory.path}/${sha256.convert(utf8.encode(key))}.json');

  @override
  Future<CachedResponse?> get(String key) async {
    final f = _file(key);
    if (!f.existsSync()) return null;
    try {
      final raw = jsonDecode(await f.readAsString()) as Map<String, dynamic>;
      final expiresAt = DateTime.fromMillisecondsSinceEpoch(raw['e'] as int);
      if (!expiresAt.isAfter(_now())) {
        await f.delete();
        return null;
      }
      return CachedResponse(body: raw['b'], expiresAt: expiresAt);
    } on Object {
      if (f.existsSync()) await f.delete();
      return null;
    }
  }

  @override
  Future<void> put(String key, Object? body, Duration maxAge) async {
    final age = clampCacheAge(maxAge);
    if (age <= Duration.zero) return;
    await directory.create(recursive: true);
    final expiresAt = _now().add(age).millisecondsSinceEpoch;
    await _file(key).writeAsString(jsonEncode({'e': expiresAt, 'b': body}));
  }

  @override
  Future<void> purgeExpired() async {
    if (!directory.existsSync()) return;
    await for (final f in directory.list()) {
      if (f is! File || !f.path.endsWith('.json')) continue;
      try {
        final raw = jsonDecode(await f.readAsString()) as Map<String, dynamic>;
        final e = DateTime.fromMillisecondsSinceEpoch(raw['e'] as int);
        if (!e.isAfter(_now())) await f.delete();
      } on Object {
        await f.delete();
      }
    }
  }

  @override
  Future<void> clear() async {
    if (directory.existsSync()) await directory.delete(recursive: true);
  }
}
