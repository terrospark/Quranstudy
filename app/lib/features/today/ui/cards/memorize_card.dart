import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/noor/widgets.dart';
import 'package:jariya/features/hifz/domain/hifz_state.dart';
import 'package:jariya/features/reader/data/reader_providers.dart';

class MemorizeCard extends ConsumerWidget {
  const MemorizeCard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final summary = ref.watch(hifzSummaryProvider).value;
    if (summary == null) return const SizedBox.shrink();
    final due = ref.watch(hifzDueProvider).value?.length ?? 0;

    // The summary does not say which juz was touched last, so use the one with the most
    // memorized and learning ayat, or juz 30 when nothing has been started.
    var juz = 30;
    var best = 0;
    for (final e in summary.juzs.entries) {
      final n = e.value.memorized + e.value.learning;
      if (n > best) {
        best = n;
        juz = e.key;
      }
    }
    final memorized = summary.juzs[juz]?.memorized ?? 0;
    final total = ref
        .watch(juzsProvider)
        .value
        ?.where((j) => j.number == juz)
        .map((j) => j.versesCount)
        .firstOrNull;
    final t = Theme.of(context).textTheme;
    return NoorCard(
      onTap: () => context.go('/memorize'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SectionLabel('Memorize', color: context.jariya.accent),
          const SizedBox(height: 8),
          Text(total == null ? '$memorized' : '$memorized / $total', style: t.headlineMedium),
          const SizedBox(height: 4),
          Text('Juz $juz · $due to revise', style: t.bodySmall),
        ],
      ),
    );
  }
}
