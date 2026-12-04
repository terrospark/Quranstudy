import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:jariya/core/dates.dart';
import 'package:jariya/features/daily_portion/data/daily_portion_repository.dart';
import 'package:jariya/features/daily_portion/domain/daily_portion_controller.dart';
import 'package:jariya/features/lessons/data/lesson_repository.dart';

/// Stars earned and current daily portion streak for one learner, keyed by learner id.
/// Fails as a whole if either source fails, so one learner's error stays on their card.
final FutureProviderFamily<({int stars, int streak}), String> learnerSummaryProvider =
    FutureProvider.family<({int stars, int streak}), String>((ref, learnerId) async {
      final date = isoDate(ref.read(clockProvider)());
      final results = await (
        ref.read(lessonRepositoryProvider).progress(learnerId),
        ref.read(dailyPortionRepositoryProvider).load(learnerId, date),
      ).wait;
      return (stars: results.$1.totalStars, streak: results.$2.streak.current);
    });
