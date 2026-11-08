import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/noor/widgets.dart';
import 'package:jariya/features/wird/domain/wird_controller.dart';

class StreakCard extends ConsumerWidget {
  const StreakCard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(wirdControllerProvider).value;
    if (state == null || state.settings == null) return const SizedBox.shrink();
    final streak = state.streak;
    final t = Theme.of(context).textTheme;
    return NoorCard(
      child: Row(
        children: [
          StreakPattern(days: streak.current),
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
