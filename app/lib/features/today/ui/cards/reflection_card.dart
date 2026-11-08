import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/noor/widgets.dart';
import 'package:jariya/core/widgets/quran_text.dart';
import 'package:jariya/features/today/data/reflection_repository.dart';

/// A short ayah with its translation. Hidden while loading or if it cannot be fetched.
class ReflectionCard extends ConsumerWidget {
  const ReflectionCard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final view = ref.watch(reflectionProvider).value;
    if (view == null) return const SizedBox.shrink();
    final t = Theme.of(context).textTheme;
    final credit = [view.reference, view.translator].where((s) => s.isNotEmpty).join(' · ');
    return NoorCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const SectionLabel('Reflection of the day'),
          const SizedBox(height: 16),
          SizedBox(
            width: double.infinity,
            child: QuranText(view.arabic, fontSize: 26, textAlign: TextAlign.center),
          ),
          const SizedBox(height: 16),
          Text('“${view.translation}”', style: t.bodyMedium),
          const SizedBox(height: 12),
          Text(credit, style: t.bodySmall),
        ],
      ),
    );
  }
}
