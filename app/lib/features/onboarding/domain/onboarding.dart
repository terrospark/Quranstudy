import 'dart:async';
import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/providers.dart';
import 'package:jariya/features/account/data/auth_service.dart';
import 'package:jariya/features/account/domain/account_models.dart';

class OnboardingDraft {
  const OnboardingDraft({
    this.started = false,
    this.signInOnly = false,
    this.ageBand,
    this.parentAcknowledged = false,
    this.level,
    this.goal,
  });

  factory OnboardingDraft.fromJson(Map<String, dynamic> j) => OnboardingDraft(
    started: j['started'] == true,
    signInOnly: j['signInOnly'] == true,
    ageBand: j['ageBand'] == null ? null : AgeBand.fromWire(j['ageBand'] as String),
    parentAcknowledged: j['parentAcknowledged'] == true,
    level: j['level'] == null ? null : ReadingLevel.fromWire(j['level'] as String),
    goal: j['goal'] == null ? null : LearningGoal.fromWire(j['goal'] as String),
  );

  final bool started;

  /// "I already have an account": skip the questions and just sign in.
  final bool signInOnly;

  /// Age band of the person who will be LEARNING.
  final AgeBand? ageBand;

  /// For under-18 learners: a parent confirmed they are setting this up.
  final bool parentAcknowledged;
  final ReadingLevel? level;
  final LearningGoal? goal;

  bool get forChild => ageBand?.isMinor ?? false;

  Map<String, Object?> toJson() => {
    'started': started,
    'signInOnly': signInOnly,
    'ageBand': ageBand?.wire,
    'parentAcknowledged': parentAcknowledged,
    'level': level?.wire,
    'goal': goal?.wire,
  };
}

enum OnboardingStep {
  welcome,
  age,
  parentHandoff,
  level,
  goal,
  account,
  createAccount,
  consent,
  childProfile,
  selfProfile,
  done,
}

/// Decides which onboarding step to show. Pure function: easy to test.
OnboardingStep resolveStep({
  required OnboardingDraft draft,
  required AuthUser? user,
  required MeState? me,
}) {
  if (!draft.started) return OnboardingStep.welcome;
  if (draft.signInOnly) {
    if (user == null) return OnboardingStep.account;
    if (me != null && me.learners.isNotEmpty) return OnboardingStep.done;
    // Signed in but no profiles yet: fall through to the questions.
  }
  if (draft.ageBand == null) return OnboardingStep.age;
  if (draft.forChild && !draft.parentAcknowledged) return OnboardingStep.parentHandoff;
  if (draft.level == null) return OnboardingStep.level;
  if (draft.goal == null) return OnboardingStep.goal;
  if (user == null) return OnboardingStep.account;
  if (me == null || me.account == null) return OnboardingStep.createAccount;
  if (draft.forChild) {
    if (me.consent != ConsentStatus.confirmed) return OnboardingStep.consent;
    if (!me.learners.any((l) => l.isChild)) return OnboardingStep.childProfile;
  } else if (!me.learners.any((l) => !l.isChild)) {
    return OnboardingStep.selfProfile;
  }
  return OnboardingStep.done;
}

class OnboardingDraftNotifier extends Notifier<OnboardingDraft> {
  static const key = 'onboarding.draft';

  @override
  OnboardingDraft build() {
    final raw = ref.watch(sharedPreferencesProvider).getString(key);
    if (raw == null) return const OnboardingDraft();
    try {
      return OnboardingDraft.fromJson(jsonDecode(raw) as Map<String, dynamic>);
    } on Object {
      return const OnboardingDraft();
    }
  }

  void _save(OnboardingDraft d) {
    state = d;
    unawaited(ref.read(sharedPreferencesProvider).setString(key, jsonEncode(d.toJson())));
  }

  void start({bool signInOnly = false}) =>
      _save(OnboardingDraft(started: true, signInOnly: signInOnly));

  void setAgeBand(AgeBand band) =>
      _save(OnboardingDraft(started: true, signInOnly: state.signInOnly, ageBand: band));

  void acknowledgeParent() => _save(
    OnboardingDraft(
      started: true,
      signInOnly: state.signInOnly,
      ageBand: state.ageBand,
      parentAcknowledged: true,
    ),
  );

  void setLevel(ReadingLevel level) => _save(
    OnboardingDraft(
      started: true,
      signInOnly: state.signInOnly,
      ageBand: state.ageBand,
      parentAcknowledged: state.parentAcknowledged,
      level: level,
    ),
  );

  void setGoal(LearningGoal goal) => _save(
    OnboardingDraft(
      started: true,
      signInOnly: state.signInOnly,
      ageBand: state.ageBand,
      parentAcknowledged: state.parentAcknowledged,
      level: state.level,
      goal: goal,
    ),
  );

  /// Go back one question.
  void back() {
    final d = state;
    if (d.goal != null) {
      return _save(
        OnboardingDraft(
          started: true,
          ageBand: d.ageBand,
          parentAcknowledged: d.parentAcknowledged,
          level: d.level,
        ),
      );
    }
    if (d.level != null) {
      return _save(
        OnboardingDraft(
          started: true,
          ageBand: d.ageBand,
          parentAcknowledged: d.parentAcknowledged,
        ),
      );
    }
    if (d.parentAcknowledged) return _save(OnboardingDraft(started: true, ageBand: d.ageBand));
    if (d.ageBand != null || d.signInOnly) return _save(const OnboardingDraft(started: true));
    _save(const OnboardingDraft());
  }

  void reset() {
    state = const OnboardingDraft();
    unawaited(ref.read(sharedPreferencesProvider).remove(key));
  }
}

final onboardingDraftProvider = NotifierProvider<OnboardingDraftNotifier, OnboardingDraft>(
  OnboardingDraftNotifier.new,
);

/// Whether the user finished onboarding or chose "just read for now".
enum OnboardingStatus { needed, skipped, done }

class OnboardingStatusNotifier extends Notifier<OnboardingStatus> {
  static const key = 'onboarding.status';

  @override
  OnboardingStatus build() {
    final v = ref.watch(sharedPreferencesProvider).getString(key);
    return OnboardingStatus.values.asNameMap()[v] ?? OnboardingStatus.needed;
  }

  void set(OnboardingStatus s) {
    state = s;
    unawaited(ref.read(sharedPreferencesProvider).setString(key, s.name));
  }
}

final onboardingStatusProvider = NotifierProvider<OnboardingStatusNotifier, OnboardingStatus>(
  OnboardingStatusNotifier.new,
);
