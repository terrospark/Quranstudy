import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/dates.dart';
import 'package:jariya/features/account/domain/account_state.dart';
import 'package:jariya/features/family/domain/family_providers.dart';
import 'package:jariya/features/wird/data/reminders.dart';
import 'package:jariya/features/wird/data/wird_repository.dart';
import 'package:jariya/features/wird/domain/wird_models.dart';

final clockProvider = Provider<Clock>((_) => DateTime.now);

/// Daily wird for the active learner. `null` when there is no active learner.
class WirdController extends AsyncNotifier<WirdState?> {
  String? get _learnerId => ref.read(activeLearnerProvider)?.id;
  String get _today => isoDate(ref.read(clockProvider)());

  /// Bumped when the last item of today's portion is marked done. A plain notifier
  /// (nothing to close), because the notifier instance survives provider rebuilds.
  final completedToday = ValueNotifier<int>(0);

  /// True from that moment until the Today streak card shows its celebration, so a
  /// completion made in the reader (Today stays mounted underneath) plays when seen.
  bool pendingCelebration = false;

  /// Returns [pendingCelebration] and clears it; the card calls this when visible.
  bool takePendingCelebration() {
    final p = pendingCelebration;
    pendingCelebration = false;
    return p;
  }

  @override
  Future<WirdState?> build() async {
    final learner = ref.watch(activeLearnerProvider);
    if (learner == null) return null;
    return await ref.read(wirdRepositoryProvider).load(learner.id, _today);
  }

  Future<void> saveSettings(WirdSettings settings) async {
    final id = _learnerId;
    if (id == null) return;
    final learner = ref.read(activeLearnerProvider)!;
    final timezone = await ref.read(deviceTimezoneProvider)();
    final saved = await ref
        .read(wirdRepositoryProvider)
        .save(
          id,
          WirdSettings(
            unit: settings.unit,
            amount: settings.amount,
            reminderTime: settings.reminderTime,
            timezone: timezone,
          ),
        );
    final scheduler = ref.read(reminderSchedulerProvider);
    if (saved.reminderTime == null) {
      await scheduler.cancel(id);
    } else {
      await scheduler.scheduleDaily(
        learnerKey: id,
        hhmm: saved.reminderTime!,
        name: learner.nickname,
      );
    }
    state = AsyncData(await ref.read(wirdRepositoryProvider).load(id, _today));
  }

  /// Adds (or with a negative number, corrects) today's progress.
  Future<void> log(int amount) async {
    final id = _learnerId;
    final current = state.value;
    if (id == null || current?.settings == null) return;
    final next = await ref.read(wirdRepositoryProvider).log(id, _today, amount, current!.settings!);
    // The log response has no portion; logging does not change it, so keep the one we have.
    state = AsyncData(
      WirdState(
        settings: next.settings,
        today: next.today,
        streak: next.streak,
        portion: next.portion ?? current.portion,
        portionError: next.portion == null ? current.portionError : next.portionError,
      ),
    );
    _refreshSummary(id, current, next);
  }

  /// Family shows each learner's streak; refresh it when this learner's streak changes.
  void _refreshSummary(String id, WirdState before, WirdState after) {
    if (before.streak.current != after.streak.current ||
        before.today.completed != after.today.completed) {
      ref.invalidate(learnerSummaryProvider(id));
    }
  }

  /// Marks one ayah of today's portion as read. Updates the card at once and
  /// puts it back (rethrowing) if the server refuses.
  Future<void> markDone(String verseKey) async {
    final id = _learnerId;
    final before = state.value;
    final portion = before?.portion;
    if (id == null || before == null || portion == null || portion.isDone(verseKey)) return;
    state = AsyncData(
      before.copyWith(
        portion: portion.copyWith(
          done: [...portion.done, verseKey],
          remaining: portion.remaining > 0 ? portion.remaining - 1 : 0,
        ),
      ),
    );
    try {
      final next = await ref.read(wirdRepositoryProvider).markDone(id, _today, verseKey);
      state = AsyncData(next);
      _refreshSummary(id, before, next);
    } on Object {
      state = AsyncData(before);
      rethrow;
    }
    // After the try/catch: a side effect here can never revert real state.
    final after = state.value?.portion;
    if (portion.remaining > 0 && after != null && after.total > 0 && after.remaining == 0) {
      pendingCelebration = true;
      completedToday.value++;
    }
  }
}

final wirdControllerProvider = AsyncNotifierProvider<WirdController, WirdState?>(
  WirdController.new,
);

/// Completed days over the last 5 weeks, for the calendar strip.
final wirdHistoryProvider = FutureProvider<Map<String, bool>>((ref) async {
  final learner = ref.watch(activeLearnerProvider);
  // Refresh after logging or completing the day, not on every optimistic done tap.
  ref.watch(
    wirdControllerProvider.select((s) => (s.value?.today.amountDone, s.value?.today.completed)),
  );
  if (learner == null) return {};
  final today = ref.read(clockProvider)();
  return await ref
      .read(wirdRepositoryProvider)
      .history(learner.id, isoDate(today.subtract(const Duration(days: 34))), isoDate(today));
});
