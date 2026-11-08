import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/core/noor/widgets.dart';
import 'package:jariya/features/account/domain/account_models.dart';
import 'package:jariya/features/account/domain/account_state.dart';

/// Offered to learners who cannot yet read Arabic.
class LearnCard extends ConsumerWidget {
  const LearnCard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final level = ref.watch(activeLearnerProvider)?.level;
    if (level != ReadingLevel.cannotRead && level != ReadingLevel.learningLetters) {
      return const SizedBox.shrink();
    }
    final t = Theme.of(context).textTheme;
    return NoorCard(
      onTap: () => context.push('/learn'),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Learn to read', style: t.titleMedium),
                const SizedBox(height: 4),
                Text('Short lessons on the Arabic letters.', style: t.bodySmall),
              ],
            ),
          ),
          const Icon(Icons.arrow_forward),
        ],
      ),
    );
  }
}
