import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/dates.dart';
import 'package:jariya/features/account/domain/account_state.dart';
import 'package:jariya/features/wird/data/reminders.dart';
import 'package:jariya/features/wird/data/wird_repository.dart';
import 'package:jariya/features/wird/domain/wird_models.dart';

final clockProvider = Provider<Clock>((_) => DateTime.now);

/// Daily wird for the active learner. `null` when there is no active learner.
class WirdController extends AsyncNotifier<WirdState?> {
  String? get _learnerId => ref.read(activeLearnerProvider)?.id;
  String get _today => isoDate(ref.read(clockProvider)());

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
    state = AsyncData(next);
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
      state = AsyncData(await ref.read(wirdRepositoryProvider).markDone(id, _today, verseKey));
    } on Object {
      state = AsyncData(before);
      rethrow;
    }
  }
}

final wirdControllerProvider = AsyncNotifierProvider<WirdController, WirdState?>(
  WirdController.new,
);

/// Completed days over the last 5 weeks, for the calendar strip.
final wirdHistoryProvider = FutureProvider<Map<String, bool>>((ref) async {
  final learner = ref.watch(activeLearnerProvider);
  ref.watch(wirdControllerProvider); // refresh after logging
  if (learner == null) return {};
  final today = ref.read(clockProvider)();
  return await ref
      .read(wirdRepositoryProvider)
      .history(learner.id, isoDate(today.subtract(const Duration(days: 34))), isoDate(today));
});
