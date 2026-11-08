import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/network/api_client.dart';
import 'package:jariya/core/providers.dart';
import 'package:jariya/features/hifz/domain/hifz_models.dart';

abstract class HifzRepository {
  Future<Map<String, AyahProgress>> chapter(String learnerId, int chapter);
  Future<void> setStatus(
    String learnerId,
    AyahStatus status,
    List<({String verseKey, int juz})> items,
    String date,
  );
  Future<List<AyahProgress>> due(String learnerId, String date);
  Future<void> review(
    String learnerId,
    String verseKey, {
    required bool good,
    required String date,
  });
  Future<HifzSummary> summary(String learnerId);
}

class ApiHifzRepository implements HifzRepository {
  ApiHifzRepository(this._api);
  final ApiClient _api;

  Map<String, dynamic> _m(Object? v) => (v as Map?)?.cast<String, dynamic>() ?? {};
  List<Map<String, dynamic>> _l(Object? v) =>
      (v as List? ?? const []).whereType<Map<String, dynamic>>().toList();

  @override
  Future<Map<String, AyahProgress>> chapter(String learnerId, int chapter) async {
    final j = _m(
      await _api.request('GET', '/v1/learners/$learnerId/hifz', query: {'chapter': '$chapter'}),
    );
    return {for (final a in _l(j['ayahs']).map(AyahProgress.fromJson)) a.verseKey: a};
  }

  @override
  Future<void> setStatus(
    String learnerId,
    AyahStatus status,
    List<({String verseKey, int juz})> items,
    String date,
  ) => _api.request(
    'POST',
    '/v1/learners/$learnerId/hifz',
    body: {
      'status': status.wire,
      'date': date,
      'items': [
        for (final i in items) {'verse_key': i.verseKey, 'juz': i.juz},
      ],
    },
  );

  @override
  Future<List<AyahProgress>> due(String learnerId, String date) async {
    final j = _m(
      await _api.request('GET', '/v1/learners/$learnerId/hifz/due', query: {'date': date}),
    );
    return _l(j['due']).map(AyahProgress.fromJson).toList();
  }

  @override
  Future<void> review(
    String learnerId,
    String verseKey, {
    required bool good,
    required String date,
  }) => _api.request(
    'POST',
    '/v1/learners/$learnerId/hifz/$verseKey/review',
    body: {'result': good ? 'good' : 'hard', 'date': date},
  );

  @override
  Future<HifzSummary> summary(String learnerId) async {
    final j = _m(await _api.request('GET', '/v1/learners/$learnerId/hifz/summary'));
    ProgressCount pc(Map<String, dynamic> m, String key) => ProgressCount(
      key: (m[key] as num).toInt(),
      learning: (m['learning'] as num).toInt(),
      memorized: (m['memorized'] as num).toInt(),
      lastReviewedAt: DateTime.tryParse(m['last_reviewed_at'] as String? ?? ''),
    );
    return HifzSummary(
      chapters: {
        for (final c in _l(j['chapters'])) (c['chapter'] as num).toInt(): pc(c, 'chapter'),
      },
      juzs: {for (final c in _l(j['juzs'])) (c['juz'] as num).toInt(): pc(c, 'juz')},
    );
  }
}

final hifzRepositoryProvider = Provider<HifzRepository>(
  (ref) => ApiHifzRepository(ref.watch(apiClientProvider)),
);
