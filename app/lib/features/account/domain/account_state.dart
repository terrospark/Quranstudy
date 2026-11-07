import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/providers.dart';
import 'package:jariya/features/account/data/account_repository.dart';
import 'package:jariya/features/account/data/auth_service.dart';
import 'package:jariya/features/account/domain/account_models.dart';

/// The signed-in account, its learner profiles and consent status.
/// `null` when nobody is signed in.
class MeNotifier extends AsyncNotifier<MeState?> {
  @override
  Future<MeState?> build() async {
    final user = await ref.watch(authUserProvider.future);
    if (user == null) return null;
    return await ref.read(accountRepositoryProvider).me();
  }

  /// Reloads from the server while keeping the current value on screen.
  Future<void> refresh() async {
    final user = ref.read(authServiceProvider).currentUser;
    state = await AsyncValue.guard(
      () async => user == null ? null : await ref.read(accountRepositoryProvider).me(),
    );
  }
}

final meProvider = AsyncNotifierProvider<MeNotifier, MeState?>(MeNotifier.new);

/// Which learner profile is in use on this device (persisted locally).
class ActiveLearnerIdNotifier extends Notifier<String?> {
  static const key = 'account.activeLearnerId';

  @override
  String? build() => ref.watch(sharedPreferencesProvider).getString(key);

  void select(String? id) {
    state = id;
    final prefs = ref.read(sharedPreferencesProvider);
    unawaited(id == null ? prefs.remove(key) : prefs.setString(key, id));
  }
}

final activeLearnerIdProvider = NotifierProvider<ActiveLearnerIdNotifier, String?>(
  ActiveLearnerIdNotifier.new,
);

/// The active learner, falling back to the account's own profile, then the first one.
final activeLearnerProvider = Provider<Learner?>((ref) {
  final me = ref.watch(meProvider).value;
  if (me == null || me.learners.isEmpty) return null;
  final id = ref.watch(activeLearnerIdProvider);
  return pickActiveLearner(me.learners, id);
});

Learner? pickActiveLearner(List<Learner> learners, String? preferredId) {
  if (learners.isEmpty) return null;
  for (final l in learners) {
    if (l.id == preferredId) return l;
  }
  return learners.firstWhere((l) => !l.isChild, orElse: () => learners.first);
}

/// True when the active profile should use the simplified child UI.
final childModeProvider = Provider<bool>(
  (ref) => ref.watch(activeLearnerProvider)?.childMode ?? false,
);
