import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/network/api_client.dart';
import 'package:jariya/core/providers.dart';
import 'package:jariya/features/account/domain/account_models.dart';

class NewLearner {
  const NewLearner({
    required this.kind,
    required this.nickname,
    required this.ageBand,
    required this.level,
    required this.goal,
  });
  final String kind;
  final String nickname;
  final AgeBand ageBand;
  final ReadingLevel level;
  final LearningGoal goal;

  Map<String, Object> toJson() => {
    'kind': kind,
    'nickname': nickname.trim(),
    'age_band': ageBand.wire,
    'level': level.wire,
    'goal': goal.wire,
  };
}

abstract class AccountRepository {
  Future<MeState> me();
  Future<void> createAccount({required String role});
  Future<Learner> createLearner(NewLearner learner);
  Future<Learner> updateLearner(String id, Map<String, Object?> changes);
  Future<void> deleteLearner(String id);
  Future<ConsentStatus> requestConsent();
  Future<ConsentStatus> consentStatus();
  Future<void> revokeConsent();
  Future<void> deleteAccount();
  Future<Map<String, dynamic>> exportData();
}

class ApiAccountRepository implements AccountRepository {
  ApiAccountRepository(this._api);
  final ApiClient _api;

  Map<String, dynamic> _map(Object? v) => (v as Map?)?.cast<String, dynamic>() ?? {};

  @override
  Future<MeState> me() async => MeState.fromJson(_map(await _api.request('GET', '/v1/me')));

  @override
  Future<void> createAccount({required String role}) =>
      _api.request('POST', '/v1/me', body: {'role': role, 'adult_attested': true});

  @override
  Future<Learner> createLearner(NewLearner learner) async {
    final res = _map(await _api.request('POST', '/v1/learners', body: learner.toJson()));
    return Learner.fromJson(_map(res['learner']));
  }

  @override
  Future<Learner> updateLearner(String id, Map<String, Object?> changes) async {
    final res = _map(await _api.request('PATCH', '/v1/learners/$id', body: changes));
    return Learner.fromJson(_map(res['learner']));
  }

  @override
  Future<void> deleteLearner(String id) => _api.request('DELETE', '/v1/learners/$id');

  @override
  Future<ConsentStatus> requestConsent() async {
    final res = _map(await _api.request('POST', '/v1/consent/request'));
    return ConsentStatus.fromWire(res['status'] as String?);
  }

  @override
  Future<ConsentStatus> consentStatus() async {
    final res = _map(await _api.request('GET', '/v1/consent'));
    return ConsentStatus.fromWire(res['status'] as String?);
  }

  @override
  Future<void> revokeConsent() => _api.request('POST', '/v1/consent/revoke');

  @override
  Future<void> deleteAccount() => _api.request('DELETE', '/v1/me');

  @override
  Future<Map<String, dynamic>> exportData() async =>
      _map(await _api.request('GET', '/v1/me/export'));
}

final accountRepositoryProvider = Provider<AccountRepository>(
  (ref) => ApiAccountRepository(ref.watch(apiClientProvider)),
);
