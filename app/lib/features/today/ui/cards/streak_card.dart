import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/jariya/ripple.dart';
import 'package:jariya/core/noor/widgets.dart';
import 'package:jariya/features/daily_portion/domain/daily_portion_controller.dart';

/// Today's streak. Finishing the daily portion sets [DailyPortionController.pendingCelebration]; the
/// card consumes it only while it is actually visible (this route current and its
/// shell branch ticking), so a completion made in the reader plays on return, once.
class StreakCard extends ConsumerStatefulWidget {
  const StreakCard({super.key});

  @override
  ConsumerState<StreakCard> createState() => _StreakCardState();
}

class _StreakCardState extends ConsumerState<StreakCard> {
  bool _celebrate = false;
  late final ValueNotifier<int> _completions;

  bool get _visible =>
      TickerMode.valuesOf(context).enabled && (ModalRoute.of(context)?.isCurrent ?? true);

  @override
  void initState() {
    super.initState();
    _completions = ref.read(dailyPortionControllerProvider.notifier).completedToday
      ..addListener(_maybe);
  }

  // Runs when the route or branch visibility changes.
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _maybe();
  }

  void _maybe() {
    if (!mounted || _celebrate || !_visible) return;
    if (!ref.read(dailyPortionControllerProvider.notifier).takePendingCelebration()) return;
    void start() {
      if (!mounted) return;
      setState(() => _celebrate = true);
      // One frame with celebrate on is enough; RippleStreak starts on the false -> true edge.
      SchedulerBinding.instance.addPostFrameCallback((_) {
        if (mounted) setState(() => _celebrate = false);
      });
    }

    if (SchedulerBinding.instance.schedulerPhase == SchedulerPhase.persistentCallbacks) {
      SchedulerBinding.instance.addPostFrameCallback((_) => start());
    } else {
      start();
    }
  }

  @override
  void dispose() {
    _completions.removeListener(_maybe);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(dailyPortionControllerProvider).value;
    if (state == null || state.settings == null) return const SizedBox.shrink();
    final streak = state.streak;
    final t = Theme.of(context).textTheme;
    return NoorCard(
      child: Row(
        children: [
          // The title below already says "N-day streak"; the mark would repeat it.
          ExcludeSemantics(
            child: RippleStreak(days: streak.current, celebrate: _celebrate),
          ),
          const SizedBox(width: 20),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('${streak.current}-day streak', style: t.titleMedium),
                const SizedBox(height: 4),
                Text('Your pattern grows a ring every day.', style: t.bodySmall),
                Text(
                  streak.graceAvailable
                      ? 'One grace day left this week.'
                      : 'Grace day used. Keep going.',
                  style: t.bodySmall,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
