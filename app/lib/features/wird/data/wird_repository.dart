import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/network/api_client.dart';
import 'package:jariya/core/providers.dart';
import 'package:jariya/features/wird/domain/wird_models.dart';

abstract class WirdRepository {
  Future<WirdState> load(String learnerId, String date);
  Future<WirdSettings> save(String learnerId, WirdSettings settings);
  Future<WirdState> log(String learnerId, String date, int amount, WirdSettings settings);
  Future<Map<String, bool>> history(String learnerId, String from, String to);

  /// Marks one ayah of today's portion as read.
  Future<WirdState> markDone(String learnerId, String date, String verseKey);
}

class ApiWirdRepository implements WirdRepository {
  ApiWirdRepository(this._api);
  final ApiClient _api;

  Map<String, dynamic> _m(Object? v) => (v as Map?)?.cast<String, dynamic>() ?? {};

  @override
  Future<WirdState> load(String learnerId, String date) async {
    final j = _m(await _api.request('GET', '/v1/learners/$learnerId/wird', query: {'date': date}));
    return _state(j);
  }

  WirdState _state(Map<String, dynamic> j) {
    final s = j['settings'];
    final p = j['portion'];
    return WirdState(
      settings: s == null ? null : WirdSettings.fromJson(_m(s)),
      today: WirdToday.fromJson(_m(j['today'])),
      streak: StreakInfo.fromJson(_m(j['streak'])),
      portion: p == null ? null : WirdPortion.fromJson(_m(p)),
      portionError: j['portion_error'] as String?,
    );
  }

  @override
  Future<WirdState> markDone(String learnerId, String date, String verseKey) async => _state(
    _m(
      await _api.request(
        'POST',
        '/v1/learners/$learnerId/wird/done',
        body: {'verse_key': verseKey, 'date': date},
      ),
    ),
  );

  @override
  Future<WirdSettings> save(String learnerId, WirdSettings settings) async {
    final j = _m(
      await _api.request('PUT', '/v1/learners/$learnerId/wird', body: settings.toJson()),
    );
    return WirdSettings.fromJson(_m(j['settings']));
  }

  @override
  Future<WirdState> log(String learnerId, String date, int amount, WirdSettings settings) async {
    final j = _m(
      await _api.request(
        'POST',
        '/v1/learners/$learnerId/wird/log',
        body: {'date': date, 'amount': amount},
      ),
    );
    return WirdState(
      settings: settings,
      today: WirdToday.fromJson(_m(j['today'])),
      streak: StreakInfo.fromJson(_m(j['streak'])),
    );
  }

  @override
  Future<Map<String, bool>> history(String learnerId, String from, String to) async {
    final j = _m(
      await _api.request(
        'GET',
        '/v1/learners/$learnerId/wird/history',
        query: {'from': from, 'to': to},
      ),
    );
    return {
      for (final d in (j['days'] as List? ?? const []).whereType<Map<String, dynamic>>())
        d['date'] as String: d['completed'] == true,
    };
  }
}

final wirdRepositoryProvider = Provider<WirdRepository>(
  (ref) => ApiWirdRepository(ref.watch(apiClientProvider)),
);
