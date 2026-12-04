import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/network/api_client.dart';
import 'package:jariya/core/providers.dart';
import 'package:jariya/features/daily_portion/domain/daily_portion_models.dart';

abstract class DailyPortionRepository {
  Future<DailyPortionState> load(String learnerId, String date);
  Future<DailyPortionSettings> save(String learnerId, DailyPortionSettings settings);
  Future<DailyPortionState> log(
    String learnerId,
    String date,
    int amount,
    DailyPortionSettings settings,
  );
  Future<Map<String, bool>> history(String learnerId, String from, String to);

  /// Marks one ayah of today's portion as read.
  Future<DailyPortionState> markDone(String learnerId, String date, String verseKey);
}

class ApiDailyPortionRepository implements DailyPortionRepository {
  ApiDailyPortionRepository(this._api);
  final ApiClient _api;

  Map<String, dynamic> _m(Object? v) => (v as Map?)?.cast<String, dynamic>() ?? {};

  @override
  Future<DailyPortionState> load(String learnerId, String date) async {
    final j = _m(
      await _api.request('GET', '/v1/learners/$learnerId/daily-portion', query: {'date': date}),
    );
    return _state(j);
  }

  DailyPortionState _state(Map<String, dynamic> j) {
    final s = j['settings'];
    final p = j['portion'];
    return DailyPortionState(
      settings: s == null ? null : DailyPortionSettings.fromJson(_m(s)),
      today: DailyPortionToday.fromJson(_m(j['today'])),
      streak: StreakInfo.fromJson(_m(j['streak'])),
      portion: p == null ? null : DailyPortionSlice.fromJson(_m(p)),
      portionError: j['portion_error'] as String?,
    );
  }

  @override
  Future<DailyPortionState> markDone(String learnerId, String date, String verseKey) async =>
      _state(
        _m(
          await _api.request(
            'POST',
            '/v1/learners/$learnerId/daily-portion/done',
            body: {'verse_key': verseKey, 'date': date},
          ),
        ),
      );

  @override
  Future<DailyPortionSettings> save(String learnerId, DailyPortionSettings settings) async {
    final j = _m(
      await _api.request('PUT', '/v1/learners/$learnerId/daily-portion', body: settings.toJson()),
    );
    return DailyPortionSettings.fromJson(_m(j['settings']));
  }

  @override
  Future<DailyPortionState> log(
    String learnerId,
    String date,
    int amount,
    DailyPortionSettings settings,
  ) async {
    final j = _m(
      await _api.request(
        'POST',
        '/v1/learners/$learnerId/daily-portion/log',
        body: {'date': date, 'amount': amount},
      ),
    );
    return DailyPortionState(
      settings: settings,
      today: DailyPortionToday.fromJson(_m(j['today'])),
      streak: StreakInfo.fromJson(_m(j['streak'])),
    );
  }

  @override
  Future<Map<String, bool>> history(String learnerId, String from, String to) async {
    final j = _m(
      await _api.request(
        'GET',
        '/v1/learners/$learnerId/daily-portion/history',
        query: {'from': from, 'to': to},
      ),
    );
    return {
      for (final d in (j['days'] as List? ?? const []).whereType<Map<String, dynamic>>())
        d['date'] as String: d['completed'] == true,
    };
  }
}

final dailyPortionRepositoryProvider = Provider<DailyPortionRepository>(
  (ref) => ApiDailyPortionRepository(ref.watch(apiClientProvider)),
);
